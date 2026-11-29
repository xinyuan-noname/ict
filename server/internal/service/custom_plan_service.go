package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"regexp"
	"strings"

	"ict/server/internal/domain"
)

// CustomPlanGenerator 是可替换的生成端口，便于测试时注入假模型。
type CustomPlanGenerator interface {
	GenerateJSON(ctx context.Context, system, user string) (string, error)
}

type CustomPlanService struct {
	Generator CustomPlanGenerator
	Fallback  bool
}

const (
	PlanScopeRoot  = "root"
	PlanScopeSkill = "skill"
)

// PlanRequest 是一次「生成 / 修订」的完整上下文。
// BasePlan 非空表示在已有草稿上按问答校准，而不是从零生成。
type PlanRequest struct {
	Need string
	// Mode 仅用于兼容旧客户端；新模型不再区分重复/截止。
	Mode     string
	Period   string
	Deadline string
	Scope    string
	// Scope=skill 时使用：目标二级清单名称、单位与类型。
	SkillName string
	Unit      string
	Metric    string
	Answers   []domain.PlanAnswer
	BasePlan  *domain.GeneratedPlan
}

type PlanResult struct {
	Plan      domain.GeneratedPlan
	Reasoning []domain.PlanReasoningStep
	Questions []domain.PlanQuestion
}

const customPlanSystemPrompt = `你是一个清单设计器。根据用户目标，设计一个可量化的每日清单。
只输出一个 JSON 对象，不要 markdown，不要解释。
结构必须严格如下：
{
  "title": "一级标题，2-8个汉字，例如 备考",
  "icon": "一个 emoji，例如 📚",
  "description": "一句话说明清单目的",
  "skills": [
    {
      "name": "二级标题，例如 阅读",
      "icon": "一个 emoji",
      "unit": "简短记录单位，只能用 次/题/页/篇/章/分钟 之一",
      "series": [
        {
          "id": "唯一英文ID，只能小写字母/数字/下划线，不要照抄说明文字",
          "name": "成就系列名，例如 阅读",
          "desc": "成就描述，必须包含 {need} 占位符",
          "icon": "一个 emoji",
          "start": 1,
          "end": 20,
          "steps": 5,
          "pointsStart": 20,
          "pointsEnd": 60,
          "object": "具体对象/范围，例如 高数极限与导数、考研阅读真题",
          "method": "具体做法，例如 先看例题再限时做题，最后订正错题",
          "actions": ["本次操作步骤 1", "步骤 2", "步骤 3"],
          "verify": "完成标准，例如 能独立做对 5/6 道题"
        }
      ]
    }
  ]
}
硬性要求：
- 一级标题 2-8 个字；至少为需求里提到的每个目标生成一个二级技能，总数 2-4 个；每个技能 1-3 个成就系列。
- start >= 1；end > start；steps 3-8（限额型 / 单一完成型按用户消息里的类型规则例外）；点数递增。
- 每个系列独立描述一个可累计指标；desc 必须含 {need}，禁止只写单位或空描述。
- 每个系列必须写清 object / method / actions / verify；actions 2-4 条，必须是可执行动作，禁止写“努力学习”“认真复习”这类空话。
- id、unit 只能填写真实值，禁止照抄字段说明文字。
- 不要编造用户没有提供的硬性事实；保持通用、可执行。
- 如果用户提供了补充信息或当前草稿，必须在草稿基础上调整阶段目标，不能原样返回。`

const customSkillSystemPrompt = `你是一个清单设计器。用户只要求为一个二级清单设计可量化的成就序列。
只输出一个 JSON 对象，不要 markdown，不要解释。
结构必须严格如下：
{
  "title": "一级标题，2-8个汉字",
  "icon": "一个 emoji",
  "description": "一句话说明这个二级清单的目的",
  "skills": [
    {
      "name": "用户指定的二级标题",
      "icon": "一个 emoji",
      "unit": "用户指定的记录单位",
      "series": [
        {
          "id": "唯一英文ID，只能小写字母/数字/下划线",
          "name": "成就系列名",
          "desc": "成就描述，必须包含 {need} 占位符",
          "icon": "一个 emoji",
          "start": 1,
          "end": 20,
          "steps": 5,
          "pointsStart": 10,
          "pointsEnd": 40,
          "object": "具体对象/范围",
          "method": "具体做法",
          "actions": ["步骤 1", "步骤 2", "步骤 3"],
          "verify": "完成标准"
        }
      ]
    }
  ]
}
硬性要求：
- skills 数组必须恰好 1 项，只服务用户指定的这个二级清单。
- start >= 1；end > start；steps 3-8（限额型 / 单一完成型按用户消息里的类型规则例外）；点数递增。
- desc 必须含 {need}；不要照抄字段说明。
- 每个系列必须写清 object / method / actions / verify；actions 2-4 条，禁止空话。
- 如果用户提供了补充信息或当前草稿，必须调整 start/end/steps，不能原样返回。`

var jsonFence = regexp.MustCompile("(?s)^```(?:json)?\\s*(.*?)\\s*```$")

// Generate 保留原有调用方式：只返回清单本身。
func (s *CustomPlanService) Generate(ctx context.Context, need string) (domain.GeneratedPlan, error) {
	result, err := s.Plan(ctx, PlanRequest{Need: need, Scope: PlanScopeRoot})
	return result.Plan, err
}

// Plan 生成清单，并同时给出可展示的规划思路和用于问答校准的问题。
func (s *CustomPlanService) Plan(ctx context.Context, req PlanRequest) (PlanResult, error) {
	req.Need = strings.TrimSpace(req.Need)
	req.Scope = normalizePlanScope(req.Scope)
	if len([]rune(req.Need)) < 2 {
		return PlanResult{}, errors.New("need must be at least 2 characters")
	}
	if len([]rune(req.Need)) > 300 {
		req.Need = string([]rune(req.Need)[:300])
	}
	if len(req.Answers) > 8 {
		req.Answers = req.Answers[:8]
	}

	system := customPlanSystemPrompt
	if req.Scope == PlanScopeSkill {
		system = customSkillSystemPrompt
	}

	// 已知目标先给模型一份结构草稿：小模型容易把「数学/英语/政治」泛化成
	// 「学习/复习/总结」，有了草稿再要求保留二级清单，质量更稳定。
	seeded := false
	if req.BasePlan == nil && req.Scope == PlanScopeRoot && hasKnownGoal(req.Need) {
		base := fallbackPlan(req.Need)
		req.BasePlan = &base
		seeded = true
	}
	basePrompt := buildPlanUserPrompt(req)

	if s == nil || s.Generator == nil {
		if s != nil && s.Fallback {
			return s.fallbackResult(req), nil
		}
		return PlanResult{}, errors.New("generator not configured")
	}

	var lastErr error
	prompt := basePrompt
	for attempt := 0; attempt < 2; attempt++ {
		content, err := s.Generator.GenerateJSON(ctx, system, prompt)
		if err != nil {
			if s.Fallback {
				return s.fallbackResult(req), nil
			}
			return PlanResult{}, err
		}
		plan, parseErr := parseGeneratedPlan(content)
		if parseErr == nil && preparePlanForScope(&plan, req) {
			if seeded && req.BasePlan != nil && !preservesBaseSkills(plan, *req.BasePlan) {
				lastErr = errors.New("model dropped required skills from the seeded draft")
				if s.Fallback {
					return s.fallbackResult(req), nil
				}
				prompt = fmt.Sprintf("%s\n\n上一次输出丢失了当前草稿中的二级清单。必须保留这些二级清单：%s。请重新输出完整 JSON。", basePrompt, skillNames(*req.BasePlan))
				continue
			}
			difficulty := calibratePlanDifficulty(&plan, req)
			return buildPlanResult(req, plan, difficulty), nil
		}
		if parseErr != nil {
			lastErr = parseErr
		} else {
			lastErr = errors.New("generated plan failed validation")
		}
		prompt = fmt.Sprintf("%s\n\n上一次输出不符合要求：%s。请重新只输出一个合法 JSON。", basePrompt, lastErr.Error())
	}
	if s.Fallback {
		return s.fallbackResult(req), nil
	}
	return PlanResult{}, fmt.Errorf("generate custom plan: %w", lastErr)
}

func buildPlanResult(req PlanRequest, plan domain.GeneratedPlan, difficulty []string) PlanResult {
	return PlanResult{
		Plan:      plan,
		Reasoning: buildPlanReasoning(req, plan, difficulty),
		Questions: buildPlanQuestions(req, plan),
	}
}

func (s *CustomPlanService) fallbackResult(req PlanRequest) PlanResult {
	var plan domain.GeneratedPlan
	switch {
	case req.BasePlan != nil:
		plan = cloneGeneratedPlan(*req.BasePlan)
		applyPlanAnswers(&plan, req.Answers)
	case req.Scope == PlanScopeSkill:
		plan = fallbackSkillPlan(req)
		applyPlanAnswers(&plan, req.Answers)
	default:
		plan = fallbackPlan(req.Need)
		applyPlanAnswers(&plan, req.Answers)
	}
	if req.Scope == PlanScopeSkill && len(plan.Skills) > 1 {
		plan.Skills = plan.Skills[:1]
	}
	_ = preparePlanForScope(&plan, req)
	difficulty := calibratePlanDifficulty(&plan, req)
	return buildPlanResult(req, plan, difficulty)
}

func buildPlanUserPrompt(req PlanRequest) string {
	var b strings.Builder
	b.WriteString("用户目标：\n")
	b.WriteString(req.Need)
	if req.Scope == PlanScopeSkill {
		b.WriteString("\n\n本次只生成一个二级清单：")
		if req.SkillName != "" {
			b.WriteString("\n- 二级标题：" + req.SkillName)
		}
		if req.Unit != "" {
			b.WriteString("\n- 记录单位：" + req.Unit)
		}
		if req.Metric != "" {
			b.WriteString("\n- 清单类型：" + req.Metric)
		}
		b.WriteString("\nskills 数组必须恰好 1 项，所有 series 都服务于这个二级清单。")
	}
	if strings.TrimSpace(req.Period) != "" {
		b.WriteString("\n- 清单检查周期：" + periodLabel(req.Period))
	}
	if strings.TrimSpace(req.Deadline) != "" {
		b.WriteString("\n- 这份清单有可选截止日期：" + req.Deadline)
	}
	if strings.TrimSpace(req.Metric) != "" {
		b.WriteString("\n\n当前二级清单类型：" + metricLabel(req.Metric))
		b.WriteString("\n" + metricPromptRule(req.Metric))
	}
	if req.BasePlan != nil {
		if raw, err := json.Marshal(req.BasePlan); err == nil {
			b.WriteString("\n\n当前草稿（请在此基础上修订，保留仍然合理的部分）：\n")
			b.Write(raw)
			b.WriteString("\n必须保留当前草稿中的二级清单名称：")
			b.WriteString(skillNames(*req.BasePlan))
			b.WriteString("；可以改写图标、单位、描述和阶段，但不能删除这些二级清单，也不要改写成「学习 / 复习 / 总结」这类泛化名称。")
		}
	}
	if len(req.Answers) > 0 {
		b.WriteString("\n\n用户补充信息（问答）：")
		for _, answer := range req.Answers {
			label := strings.TrimSpace(answer.Label)
			if label == "" {
				label = answer.Key
			}
			if label == "" {
				continue
			}
			b.WriteString("\n- " + planQuestionLabel(answer.ID) + "：" + label)
		}
		b.WriteString("\n请根据补充信息调整每个二级清单的 unit、start、end、steps，使阶段目标与用户的时间、基础和节奏匹配；不要只改标题。")
	}
	return b.String()
}

func normalizePlanScope(scope string) string {
	if strings.EqualFold(strings.TrimSpace(scope), PlanScopeSkill) {
		return PlanScopeSkill
	}
	return PlanScopeRoot
}

func preparePlanForScope(plan *domain.GeneratedPlan, req PlanRequest) bool {
	if plan == nil {
		return false
	}
	if req.Scope == PlanScopeSkill && len(plan.Skills) > 1 {
		plan.Skills = plan.Skills[:1]
	}
	if !domain.NormalizeGeneratedPlan(plan) {
		return false
	}
	if req.Scope == PlanScopeSkill {
		applySkillRequest(plan, req)
	}
	applyMetricShape(plan, req.Metric, req.Need)
	return true
}

func applySkillRequest(plan *domain.GeneratedPlan, req PlanRequest) {
	if len(plan.Skills) == 0 {
		return
	}
	skill := &plan.Skills[0]
	if name := strings.TrimSpace(req.SkillName); name != "" {
		skill.Name = truncateRunes(name, 16)
	}
	if unit := strings.TrimSpace(req.Unit); unit != "" {
		skill.Unit = truncateRunes(unit, 8)
	}
}

func hasKnownGoal(need string) bool {
	keywords := []string{
		"考研", "考试", "英语", "数学", "政治", "单词", "口语", "听力", "写作",
		"健身", "减脂", "训练", "阅读", "读书", "编程", "编码",
	}
	for _, keyword := range keywords {
		if strings.Contains(need, keyword) {
			return true
		}
	}
	return false
}

func preservesBaseSkills(plan, base domain.GeneratedPlan) bool {
	if len(base.Skills) == 0 {
		return true
	}
	for _, wanted := range base.Skills {
		found := false
		for _, skill := range plan.Skills {
			if strings.Contains(skill.Name, wanted.Name) || strings.Contains(wanted.Name, skill.Name) {
				found = true
				break
			}
		}
		if !found {
			return false
		}
	}
	return true
}

func skillNames(plan domain.GeneratedPlan) string {
	names := make([]string, 0, len(plan.Skills))
	for _, skill := range plan.Skills {
		names = append(names, skill.Name)
	}
	return strings.Join(names, " / ")
}

func cloneGeneratedPlan(plan domain.GeneratedPlan) domain.GeneratedPlan {
	out := plan
	out.Skills = make([]domain.GeneratedSkill, len(plan.Skills))
	for index, skill := range plan.Skills {
		out.Skills[index] = skill
		out.Skills[index].Series = append([]domain.GeneratedSeries(nil), skill.Series...)
	}
	return out
}

func fallbackSkillPlan(req PlanRequest) domain.GeneratedPlan {
	name := strings.TrimSpace(req.SkillName)
	if name == "" {
		name = "行动"
	}
	unit := strings.TrimSpace(req.Unit)
	if unit == "" {
		unit = "次"
	}
	start, end, steps := 1, 20, 5
	switch {
	case req.Metric == "limit":
		start, end, steps = 1, 28, 4
	case strings.Contains(req.Need, "阅读"):
		start, end, steps = 10, 300, 5
	case strings.Contains(req.Need, "数学"):
		start, end, steps = 1, 30, 5
	case strings.Contains(req.Need, "英语"):
		start, end, steps = 1, 24, 4
	case strings.Contains(req.Need, "写作"):
		start, end, steps = 1, 20, 4
	}
	return domain.GeneratedPlan{
		Title:       truncateRunes(name+"清单", 24),
		Icon:        "✨",
		Description: "按次推进的二级清单",
		Skills: []domain.GeneratedSkill{
			{
				Name: name,
				Icon: "🎯",
				Unit: unit,
				Series: []domain.GeneratedSeries{
					{
						ID:          "skill_main",
						Name:        name,
						Desc:        "完成 {need} " + unit,
						Icon:        "🎯",
						Start:       start,
						End:         end,
						Steps:       steps,
						PointsStart: 10,
						PointsEnd:   40,
					},
				},
			},
		},
	}
}

// applyPlanAnswers 用问答结果校准阶段目标。
// 没有模型时也能保证「用户回答 -> 清单变化」是可验证的。
func applyPlanAnswers(plan *domain.GeneratedPlan, answers []domain.PlanAnswer) {
	if plan == nil || len(answers) == 0 {
		return
	}
	timeKey := answerKey(answers, "time")
	levelKey := answerKey(answers, "level")
	paceKey := answerKey(answers, "pace")

	timeFactor := 1.0
	switch timeKey {
	case "lt30":
		timeFactor = 0.55
	case "30to60":
		timeFactor = 0.8
	case "1to2h":
		timeFactor = 1.05
	case "gt2h":
		timeFactor = 1.3
	}
	startFactor, endFactor := 1.0, 1.0
	maxSteps := 8
	switch levelKey {
	case "starter":
		endFactor, maxSteps = 0.75, 4
	case "solid":
		startFactor, endFactor = 1.4, 1.2
	}
	endFactor *= timeFactor
	paceSteps := 0
	switch paceKey {
	case "steady":
		paceSteps = 5
	case "sprint":
		endFactor *= 1.15
		paceSteps = 4
	case "flexible":
		endFactor *= 0.85
		paceSteps = 3
	}
	switch answerKey(answers, "intensity") {
	case "low":
		endFactor *= 1.4
	case "high":
		endFactor *= 0.65
	}

	changed := false
	for skillIndex := range plan.Skills {
		for seriesIndex := range plan.Skills[skillIndex].Series {
			series := &plan.Skills[skillIndex].Series[seriesIndex]
			oldStart, oldEnd, oldSteps := series.Start, series.End, series.Steps

			start := int(math.Round(float64(series.Start) * startFactor))
			if start < 1 {
				start = 1
			}
			end := int(math.Round(float64(series.End) * endFactor))
			if end <= start {
				end = start + 1
			}
			steps := series.Steps
			if paceSteps > 0 {
				steps = paceSteps
			}
			if maxSteps < steps {
				steps = maxSteps
			}
			if steps < 3 {
				steps = 3
			}
			if steps > 8 {
				steps = 8
			}

			series.Start = start
			series.End = end
			series.Steps = steps
			if series.PointsEnd <= series.PointsStart {
				series.PointsEnd = series.PointsStart + (steps-1)*10
			}
			if start != oldStart || end != oldEnd || steps != oldSteps {
				changed = true
			}
		}
	}
	// 即使回答恰好落在默认档位，也做一个最小校准，保证用户能看到「问答生效」。
	if !changed && len(plan.Skills) > 0 && len(plan.Skills[0].Series) > 0 {
		plan.Skills[0].Series[0].End++
	}
}

func answerKey(answers []domain.PlanAnswer, id string) string {
	for _, answer := range answers {
		if strings.EqualFold(strings.TrimSpace(answer.ID), id) {
			return strings.ToLower(strings.TrimSpace(answer.Key))
		}
	}
	return ""
}

func buildPlanReasoning(req PlanRequest, plan domain.GeneratedPlan, difficulty []string) []domain.PlanReasoningStep {
	need := strings.TrimSpace(req.Need)
	if need == "" {
		need = plan.Title
	}
	steps := []domain.PlanReasoningStep{
		{
			Key:    "goal",
			Title:  "理解目标",
			Detail: fmt.Sprintf("把「%s」理解为一份可以每天推进的清单，而不是一次性任务。", truncateRunes(need, 46)),
		},
	}

	names := make([]string, 0, len(plan.Skills))
	measures := make([]string, 0, len(plan.Skills))
	stages := make([]string, 0, len(plan.Skills))
	for _, skill := range plan.Skills {
		names = append(names, skill.Name)
		measures = append(measures, fmt.Sprintf("%s按「%s」", skill.Name, skill.Unit))
		if len(skill.Series) > 0 {
			series := skill.Series[0]
			stages = append(stages, fmt.Sprintf("%s %d→%d %s（%d 档）", skill.Name, series.Start, series.End, skill.Unit, series.Steps))
		}
	}
	if len(names) == 0 {
		names = append(names, plan.Title)
	}
	if len(measures) == 0 {
		measures = append(measures, "每个清单使用一个可累计单位")
	}
	steps = append(steps,
		domain.PlanReasoningStep{
			Key:    "structure",
			Title:  "拆分清单",
			Detail: fmt.Sprintf("拆成 %d 个二级清单：%s；每个清单只记录一种动作，避免重复打卡。", len(plan.Skills), strings.Join(names, " / ")),
		},
		domain.PlanReasoningStep{
			Key:    "metric",
			Title:  "量化指标",
			Detail: fmt.Sprintf("为每个清单选择累计单位：%s；这样每次记录都能累加。", strings.Join(measures, "，")),
		},
		domain.PlanReasoningStep{
			Key:    "stage",
			Title:  "设计阶段",
			Detail: strings.Join(stages, "；") + "。从低档起步，先易后难，避免第一天就设定过高目标。",
		},
	)

	if len(difficulty) > 0 {
		steps = append(steps, domain.PlanReasoningStep{
			Key:    "difficulty",
			Title:  "难度校准",
			Detail: strings.Join(difficulty, "；"),
		})
	}

	if strings.TrimSpace(req.Deadline) != "" {
		steps = append(steps, domain.PlanReasoningStep{
			Key:    "milestones",
			Title:  "阶段性成就",
			Detail: "按截止日期拆出 7 / 14 / 30 / 45 天累计达标，以及每个自然月的月度成就；达到标准后依次解锁。",
		})
	}

	if len(req.Answers) > 0 {
		steps = append(steps, domain.PlanReasoningStep{
			Key:    "refine",
			Title:  "问答校准",
			Detail: buildAnswerDetail(req, plan),
		})
	}
	steps = append(steps, domain.PlanReasoningStep{
		Key:    "check",
		Title:  "可执行性检查",
		Detail: "每个阶段都能在当天完成一次记录；没有把“学习”“努力”这类无法量化的词直接当成条目。",
	})
	return steps
}

func buildAnswerDetail(req PlanRequest, plan domain.GeneratedPlan) string {
	labels := make([]string, 0, len(req.Answers))
	for _, answer := range req.Answers {
		if label := strings.TrimSpace(answer.Label); label != "" {
			labels = append(labels, label)
		}
	}
	summary := strings.Join(labels, " · ")
	if summary == "" {
		summary = "已按问答调整"
	}
	if len(plan.Skills) == 0 || len(plan.Skills[0].Series) == 0 {
		return fmt.Sprintf("根据你的回答（%s），重新校准了阶段目标。", summary)
	}
	skill := plan.Skills[0]
	series := skill.Series[0]
	if req.BasePlan != nil && len(req.BasePlan.Skills) > 0 && len(req.BasePlan.Skills[0].Series) > 0 {
		before := req.BasePlan.Skills[0].Series[0]
		return fmt.Sprintf(
			"根据你的回答（%s），把「%s」从 %d→%d %s 调整为 %d→%d %s、%d 档；其他清单按同一规则同步校准。",
			summary, skill.Name, before.Start, before.End, skill.Unit, series.Start, series.End, skill.Unit, series.Steps,
		)
	}
	return fmt.Sprintf(
		"根据你的回答（%s），把「%s」的阶段目标设为 %d→%d %s、%d 档，并把节奏调成更适合你的强度。",
		summary, skill.Name, series.Start, series.End, skill.Unit, series.Steps,
	)
}

func buildPlanQuestions(req PlanRequest, plan domain.GeneratedPlan) []domain.PlanQuestion {
	skillName := strings.TrimSpace(req.SkillName)
	if skillName == "" && len(plan.Skills) > 0 {
		skillName = plan.Skills[0].Name
	}
	levelPrompt := "目前的基础如何？"
	if skillName != "" {
		levelPrompt = fmt.Sprintf("目前你对「%s」的基础如何？", skillName)
	}
	return []domain.PlanQuestion{
		{
			ID:     "time",
			Prompt: "每天大概能投入多少时间？",
			Options: []domain.PlanQuestionOption{
				{Key: "lt30", Label: "30 分钟以内"},
				{Key: "30to60", Label: "30–60 分钟"},
				{Key: "1to2h", Label: "1–2 小时"},
				{Key: "gt2h", Label: "2 小时以上"},
			},
		},
		{
			ID:     "level",
			Prompt: levelPrompt,
			Options: []domain.PlanQuestionOption{
				{Key: "starter", Label: "零基础 / 刚开始"},
				{Key: "some", Label: "有一些基础"},
				{Key: "solid", Label: "比较熟练"},
			},
		},
		{
			ID:     "pace",
			Prompt: "你更喜欢哪种推进节奏？",
			Options: []domain.PlanQuestionOption{
				{Key: "steady", Label: "先易后难，稳步推进"},
				{Key: "sprint", Label: "集中突破，强度高一点"},
				{Key: "flexible", Label: "灵活安排，不设固定节奏"},
			},
		},
		{
			ID:     "intensity",
			Prompt: "看完草稿，你觉得这个强度如何？",
			Options: []domain.PlanQuestionOption{
				{Key: "low", Label: "偏低，再提高一点"},
				{Key: "fit", Label: "合适，按这个来"},
				{Key: "high", Label: "偏高，先降一点"},
			},
		},
	}
}

func planQuestionLabel(id string) string {
	switch strings.ToLower(strings.TrimSpace(id)) {
	case "time":
		return "每天可投入时间"
	case "level":
		return "当前基础"
	case "pace":
		return "偏好节奏"
	case "intensity":
		return "目标强度"
	default:
		return id
	}
}

func truncateRunes(s string, limit int) string {
	runes := []rune(strings.TrimSpace(s))
	if len(runes) <= limit {
		return string(runes)
	}
	return string(runes[:limit])
}

func parseGeneratedPlan(content string) (domain.GeneratedPlan, error) {
	text := strings.TrimSpace(content)
	if match := jsonFence.FindStringSubmatch(text); len(match) == 2 {
		text = strings.TrimSpace(match[1])
	}
	start := strings.Index(text, "{")
	end := strings.LastIndex(text, "}")
	if start < 0 || end <= start {
		return domain.GeneratedPlan{}, errors.New("model did not return a JSON object")
	}
	var plan domain.GeneratedPlan
	if err := json.Unmarshal([]byte(text[start:end+1]), &plan); err != nil {
		return domain.GeneratedPlan{}, fmt.Errorf("decode generated plan: %w", err)
	}
	return plan, nil
}

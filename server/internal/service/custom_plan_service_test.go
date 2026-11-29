package service

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"ict/server/internal/domain"
)

type fakePlanGenerator struct {
	outputs []string
	prompts []string
	calls   int
	err     error
}

func (f *fakePlanGenerator) GenerateJSON(_ context.Context, _ string, user string) (string, error) {
	f.prompts = append(f.prompts, user)
	if f.err != nil {
		return "", f.err
	}
	if f.calls >= len(f.outputs) {
		return "", errors.New("no output")
	}
	out := f.outputs[f.calls]
	f.calls++
	return out, nil
}

const validPlanJSON = `{
  "title": "备考",
  "icon": "📚",
  "description": "每天推进一点",
  "skills": [
    {
      "name": "阅读",
      "icon": "📖",
      "unit": "页",
      "series": [
        {
          "id": "reading_main",
          "name": "阅读",
          "desc": "阅读累计达到 {need} 页",
          "icon": "📖",
          "start": 10,
          "end": 300,
          "steps": 5,
          "pointsStart": 20,
          "pointsEnd": 60
        }
      ]
    }
  ]
}`

func TestCustomPlanGenerate(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen}
	plan, err := svc.Generate(context.Background(), "每天读一点书")
	if err != nil {
		t.Fatalf("Generate: %v", err)
	}
	if plan.Title != "备考" || len(plan.Skills) != 1 || plan.Skills[0].Series[0].ID != "reading_main" {
		t.Fatalf("unexpected plan: %+v", plan)
	}
}

func TestCustomPlanRetriesInvalidJSON(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{"not json", validPlanJSON}}
	svc := &CustomPlanService{Generator: gen}
	if _, err := svc.Generate(context.Background(), "提升表达能力"); err != nil {
		t.Fatalf("Generate after retry: %v", err)
	}
	if gen.calls != 2 {
		t.Fatalf("expected 2 calls, got %d", gen.calls)
	}
}

func TestCustomPlanRejectsEmptyNeed(t *testing.T) {
	svc := &CustomPlanService{Generator: &fakePlanGenerator{outputs: []string{validPlanJSON}}}
	if _, err := svc.Generate(context.Background(), " "); err == nil {
		t.Fatal("expected error for empty need")
	}
}

func TestFallbackPlanUsesConcreteSkills(t *testing.T) {
	plan := fallbackPlan("我想用三个月准备考研")
	if plan.Title != "考研" {
		t.Fatalf("title=%q, want 考研", plan.Title)
	}
	names := []string{}
	for _, skill := range plan.Skills {
		names = append(names, skill.Name)
	}
	if len(names) < 3 || names[0] == "学习" {
		t.Fatalf("fallback should be concrete, got %v", names)
	}
}

const twoSkillJSON = `{
  "title": "备考",
  "icon": "📚",
  "description": "每天推进一点",
  "skills": [
    {
      "name": "阅读",
      "icon": "📖",
      "unit": "页",
      "series": [
        {
          "id": "reading_main",
          "name": "阅读",
          "desc": "阅读累计达到 {need} 页",
          "icon": "📖",
          "start": 10,
          "end": 300,
          "steps": 5,
          "pointsStart": 20,
          "pointsEnd": 60
        }
      ]
    },
    {
      "name": "写作",
      "icon": "✍️",
      "unit": "篇",
      "series": [
        {
          "id": "writing_main",
          "name": "写作",
          "desc": "写作累计达到 {need} 篇",
          "icon": "✍️",
          "start": 1,
          "end": 30,
          "steps": 5,
          "pointsStart": 20,
          "pointsEnd": 60
        }
      ]
    }
  ]
}`

const reviewPlanJSON = `{
  "title": "复盘",
  "icon": "📝",
  "description": "每天复盘",
  "skills": [
    {
      "name": "复盘",
      "icon": "📝",
      "unit": "次",
      "series": [
        {
          "id": "review_main",
          "name": "复盘",
          "desc": "复盘累计达到 {need} 次",
          "icon": "📝",
          "start": 1,
          "end": 10,
          "steps": 5,
          "pointsStart": 10,
          "pointsEnd": 40
        }
      ]
    }
  ]
}`

const mathPlanJSON = `{
  "title": "考研",
  "icon": "📚",
  "description": "备考",
  "skills": [
    {
      "name": "数学",
      "icon": "📐",
      "unit": "题",
      "series": [
        {
          "id": "math_main",
          "name": "数学",
          "desc": "完成 {need} 道题",
          "icon": "📐",
          "start": 1,
          "end": 30,
          "steps": 5,
          "pointsStart": 10,
          "pointsEnd": 40
        }
      ]
    }
  ]
}`

func mustTestPlan(t *testing.T, raw string) domain.GeneratedPlan {
	t.Helper()
	plan, err := parseGeneratedPlan(raw)
	if err != nil {
		t.Fatalf("parse test plan: %v", err)
	}
	if !domain.NormalizeGeneratedPlan(&plan) {
		t.Fatal("test plan failed normalize")
	}
	return plan
}

func TestPlanReturnsReasoningAndQuestions(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen}
	result, err := svc.Plan(context.Background(), PlanRequest{Need: "每天读一点书", Scope: PlanScopeRoot})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if len(result.Reasoning) < 4 {
		t.Fatalf("reasoning steps = %d, want >= 4", len(result.Reasoning))
	}
	if len(result.Questions) != 4 {
		t.Fatalf("questions = %d, want 4", len(result.Questions))
	}
	if result.Questions[0].ID != "time" || len(result.Questions[0].Options) < 3 {
		t.Fatalf("unexpected questions: %+v", result.Questions)
	}
	found := false
	for _, step := range result.Reasoning {
		if step.Key == "structure" && strings.Contains(step.Detail, "阅读") {
			found = true
		}
	}
	if !found {
		t.Fatalf("reasoning should describe 阅读: %+v", result.Reasoning)
	}
}

func TestPlanPromptIncludesAnswersAndBasePlan(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen}
	base := mustTestPlan(t, validPlanJSON)
	_, err := svc.Plan(context.Background(), PlanRequest{
		Need:     "每天读一点书",
		BasePlan: &base,
		Answers: []domain.PlanAnswer{
			{ID: "time", Key: "30to60", Label: "30–60 分钟"},
			{ID: "level", Key: "starter", Label: "零基础 / 刚开始"},
			{ID: "pace", Key: "steady", Label: "先易后难，稳步推进"},
		},
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if len(gen.prompts) != 1 {
		t.Fatalf("prompts = %d, want 1", len(gen.prompts))
	}
	prompt := gen.prompts[0]
	for _, want := range []string{"30–60 分钟", "当前草稿", "用户补充信息", "阅读"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("prompt missing %q:\n%s", want, prompt)
		}
	}
}

func TestFallbackRefineAppliesAnswers(t *testing.T) {
	base := mustTestPlan(t, reviewPlanJSON)
	svc := &CustomPlanService{Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{
		Need:     "每天复盘一次",
		BasePlan: &base,
		Answers: []domain.PlanAnswer{
			{ID: "time", Key: "30to60", Label: "30–60 分钟"},
			{ID: "level", Key: "starter", Label: "零基础 / 刚开始"},
			{ID: "pace", Key: "steady", Label: "先易后难，稳步推进"},
		},
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	got := result.Plan.Skills[0].Series[0]
	if got.End >= base.Skills[0].Series[0].End {
		t.Fatalf("refined end = %d, base end = %d; want a smaller target", got.End, base.Skills[0].Series[0].End)
	}
	if got.Steps != 4 {
		t.Fatalf("refined steps = %d, want 4", got.Steps)
	}
	if base.Skills[0].Series[0].End != 10 || base.Skills[0].Series[0].Steps != 5 {
		t.Fatalf("base plan was mutated: %+v", base.Skills[0].Series[0])
	}
	found := false
	for _, step := range result.Reasoning {
		if step.Key == "refine" && strings.Contains(step.Detail, "30–60 分钟") {
			found = true
		}
	}
	if !found {
		t.Fatalf("reasoning missing answer calibration: %+v", result.Reasoning)
	}
}

func TestSkillScopeKeepsSingleSkill(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{twoSkillJSON}}
	svc := &CustomPlanService{Generator: gen}
	result, err := svc.Plan(context.Background(), PlanRequest{
		Need:      "为「数学真题」规划一个超过型清单，单位是题。",
		Scope:     PlanScopeSkill,
		SkillName: "数学真题",
		Unit:      "题",
		Metric:    "exceed",
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if len(result.Plan.Skills) != 1 {
		t.Fatalf("skills = %d, want 1", len(result.Plan.Skills))
	}
	if result.Plan.Skills[0].Name != "数学真题" || result.Plan.Skills[0].Unit != "题" {
		t.Fatalf("unexpected skill: %+v", result.Plan.Skills[0])
	}
	if !strings.Contains(gen.prompts[0], "skills 数组必须恰好 1 项") {
		t.Fatalf("skill prompt missing single-skill rule:\n%s", gen.prompts[0])
	}
}

func TestFallbackSkillScopeUsesRequestedNameAndUnit(t *testing.T) {
	svc := &CustomPlanService{Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{
		Need:      "为「数学真题」规划一个超过型清单，单位是题。",
		Scope:     PlanScopeSkill,
		SkillName: "数学真题",
		Unit:      "题",
		Metric:    "exceed",
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	skill := result.Plan.Skills[0]
	if skill.Name != "数学真题" || skill.Unit != "题" {
		t.Fatalf("unexpected skill: %+v", skill)
	}
	if skill.Series[0].End != 540 {
		t.Fatalf("fallback end = %d, want 540 (90 天 × 每天 6 题基准)", skill.Series[0].End)
	}
	if !strings.Contains(result.Questions[1].Prompt, "数学真题") {
		t.Fatalf("level question should mention skill: %+v", result.Questions[1])
	}
}

func TestPlanDaysParsesDuration(t *testing.T) {
	cases := []struct {
		need string
		want int
	}{
		{"我想用 3 个月准备考研", 90},
		{"6 周提升英语口语", 42},
		{"90 天养成阅读习惯", 90},
		{"没有写周期", 90},
	}
	for _, tc := range cases {
		if got := planDays(PlanRequest{Need: tc.need}); got != tc.want {
			t.Fatalf("planDays(%q) = %d, want %d", tc.need, got, tc.want)
		}
	}
}

func TestDailyAmountFromNeed(t *testing.T) {
	if got := dailyAmountFromNeed("每天读 20 页并做笔记", "页"); got != 20 {
		t.Fatalf("dailyAmountFromNeed = %v, want 20", got)
	}
	if got := dailyAmountFromNeed("每天做 10 道真题", "题"); got != 10 {
		t.Fatalf("dailyAmountFromNeed(道->题) = %v, want 10", got)
	}
	if got := dailyAmountFromNeed("没有具体数量", "页"); got != 0 {
		t.Fatalf("dailyAmountFromNeed = %v, want 0", got)
	}
}

func TestDifficultyCalibrationRaisesLowTargets(t *testing.T) {
	base := mustTestPlan(t, mathPlanJSON)
	svc := &CustomPlanService{Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{
		Need:     "我想用 3 个月准备考研数学",
		BasePlan: &base,
		Answers: []domain.PlanAnswer{
			{ID: "time", Key: "1to2h", Label: "1–2 小时"},
			{ID: "level", Key: "some", Label: "有一些基础"},
			{ID: "pace", Key: "steady", Label: "先易后难，稳步推进"},
		},
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	got := result.Plan.Skills[0].Series[0]
	if got.End != 648 {
		t.Fatalf("calibrated end = %d, want 648 (90 天 × 每天 6 题 × 1.2)", got.End)
	}
	if base.Skills[0].Series[0].End != 30 {
		t.Fatalf("base plan was mutated: %+v", base.Skills[0].Series[0])
	}
	found := false
	for _, step := range result.Reasoning {
		if step.Key == "difficulty" && strings.Contains(step.Detail, "648") {
			found = true
		}
	}
	if !found {
		t.Fatalf("reasoning missing difficulty calibration: %+v", result.Reasoning)
	}
}

func TestIntensityAnswerAdjustsDifficulty(t *testing.T) {
	base := mustTestPlan(t, mathPlanJSON)
	svc := &CustomPlanService{Fallback: true}
	baseAnswers := []domain.PlanAnswer{
		{ID: "time", Key: "1to2h", Label: "1–2 小时"},
		{ID: "level", Key: "some", Label: "有一些基础"},
		{ID: "pace", Key: "steady", Label: "先易后难，稳步推进"},
	}
	low := append(append([]domain.PlanAnswer{}, baseAnswers...), domain.PlanAnswer{ID: "intensity", Key: "low", Label: "偏低，再提高一点"})
	high := append(append([]domain.PlanAnswer{}, baseAnswers...), domain.PlanAnswer{ID: "intensity", Key: "high", Label: "偏高，先降一点"})
	lowResult, err := svc.Plan(context.Background(), PlanRequest{Need: "我想用 3 个月准备考研数学", BasePlan: &base, Answers: low})
	if err != nil {
		t.Fatalf("low Plan: %v", err)
	}
	highResult, err := svc.Plan(context.Background(), PlanRequest{Need: "我想用 3 个月准备考研数学", BasePlan: &base, Answers: high})
	if err != nil {
		t.Fatalf("high Plan: %v", err)
	}
	lowEnd := lowResult.Plan.Skills[0].Series[0].End
	highEnd := highResult.Plan.Skills[0].Series[0].End
	if lowEnd <= highEnd {
		t.Fatalf("low intensity end = %d, high = %d; want low > high", lowEnd, highEnd)
	}
}

func TestFallbackKaoyanDifficultyCalibration(t *testing.T) {
	svc := &CustomPlanService{Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{Need: "我想用 3 个月准备考研，每天学数学、英语和政治。"})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if len(result.Plan.Skills) != 3 {
		t.Fatalf("skills = %d, want 3", len(result.Plan.Skills))
	}
	want := map[string]int{"数学": 540, "英语": 180, "政治": 90}
	for _, skill := range result.Plan.Skills {
		if len(skill.Series) == 0 {
			t.Fatalf("skill %s has no series", skill.Name)
		}
		if got := skill.Series[0].End; got != want[skill.Name] {
			t.Fatalf("%s end = %d, want %d", skill.Name, got, want[skill.Name])
		}
	}
	found := false
	for _, step := range result.Reasoning {
		if step.Key == "difficulty" && strings.Contains(step.Detail, "数学") && strings.Contains(step.Detail, "540") {
			found = true
		}
	}
	if !found {
		t.Fatalf("reasoning missing kaoyan difficulty calibration: %+v", result.Reasoning)
	}
}

func TestSeededRootPlanFallsBackWhenModelDropsSkills(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen, Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{
		Need: "我想用 3 个月准备考研，每天学数学、英语和政治。",
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	names := make([]string, 0, len(result.Plan.Skills))
	for _, skill := range result.Plan.Skills {
		names = append(names, skill.Name)
	}
	for _, want := range []string{"数学", "英语", "政治"} {
		found := false
		for _, name := range names {
			if strings.Contains(name, want) {
				found = true
			}
		}
		if !found {
			t.Fatalf("fallback lost %s: %v", want, names)
		}
	}
	if len(gen.prompts) != 1 {
		t.Fatalf("prompts = %d, want 1 (fallback should not retry)", len(gen.prompts))
	}
	for _, want := range []string{"当前草稿", "必须保留", "数学"} {
		if !strings.Contains(gen.prompts[0], want) {
			t.Fatalf("seeded prompt missing %q:\n%s", want, gen.prompts[0])
		}
	}
}

func TestSeededRootPlanAcceptsSubjects(t *testing.T) {
	need := "我想用 3 个月准备考研，每天学数学、英语和政治。"
	base := fallbackPlan(need)
	raw, err := json.Marshal(base)
	if err != nil {
		t.Fatalf("marshal base: %v", err)
	}
	gen := &fakePlanGenerator{outputs: []string{string(raw)}}
	svc := &CustomPlanService{Generator: gen, Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{Need: need})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if len(result.Plan.Skills) != 3 {
		t.Fatalf("skills = %d, want 3", len(result.Plan.Skills))
	}
	if !strings.Contains(result.Plan.Title, "考研") {
		t.Fatalf("title = %q, want 考研", result.Plan.Title)
	}
}

func TestUnknownNeedDoesNotSeedDraft(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen, Fallback: true}
	if _, err := svc.Plan(context.Background(), PlanRequest{Need: "提升表达能力"}); err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if strings.Contains(gen.prompts[0], "当前草稿") {
		t.Fatalf("unknown need should not seed a draft:\n%s", gen.prompts[0])
	}
}

func TestPreservesBaseSkills(t *testing.T) {
	base := mustTestPlan(t, mathPlanJSON)
	if !preservesBaseSkills(mustTestPlan(t, mathPlanJSON), base) {
		t.Fatal("same skill should be preserved")
	}
	if preservesBaseSkills(mustTestPlan(t, validPlanJSON), base) {
		t.Fatal("missing 数学 should not be treated as preserved")
	}
}

func TestPlanFillsExecutionGuide(t *testing.T) {
	plan := mustTestPlan(t, validPlanJSON)
	series := plan.Skills[0].Series[0]
	if series.Object == "" || series.Method == "" || series.Verify == "" {
		t.Fatalf("guide incomplete: %+v", series)
	}
	if len(series.Actions) < 2 {
		t.Fatalf("actions = %d, want >= 2", len(series.Actions))
	}
	if !strings.Contains(series.Object, "阅读") && !strings.Contains(series.Object, "英语") {
		t.Fatalf("unexpected object: %q", series.Object)
	}
}

func TestMetricShapeCompletion(t *testing.T) {
	plan := mustTestPlan(t, mathPlanJSON)
	applyMetricShape(&plan, "completion", "3 个月考研数学")
	series := plan.Skills[0].Series
	if len(series) < 2 {
		t.Fatalf("completion series = %d, want >= 2", len(series))
	}
	for _, item := range series {
		if item.Start != 1 || item.End != 1 || item.Steps != 1 {
			t.Fatalf("completion item not one-shot: %+v", item)
		}
		if !strings.Contains(item.Desc, "{need}") {
			t.Fatalf("completion desc missing {need}: %q", item.Desc)
		}
		if len(item.Actions) < 2 {
			t.Fatalf("completion actions = %v", item.Actions)
		}
	}
}

func TestMetricShapeLimit(t *testing.T) {
	plan := mustTestPlan(t, mathPlanJSON)
	applyMetricShape(&plan, "limit", "每天最多 20 元")
	series := plan.Skills[0].Series
	if len(series) != 1 {
		t.Fatalf("limit series = %d, want 1", len(series))
	}
	item := series[0]
	if item.Start != 1 || item.End != 20 || item.Steps != 1 {
		t.Fatalf("limit item = %+v, want 1→20 steps 1", item)
	}
	if !strings.Contains(item.Desc, "控制在 {need}") {
		t.Fatalf("limit desc = %q", item.Desc)
	}
	if len(item.Actions) != 3 {
		t.Fatalf("limit actions = %v", item.Actions)
	}
}

func TestMetricShapeMulti(t *testing.T) {
	plan := mustTestPlan(t, mathPlanJSON)
	applyMetricShape(&plan, "multi", "每天多种形式练习")
	if got := len(plan.Skills[0].Series); got < 2 {
		t.Fatalf("multi series = %d, want >= 2", got)
	}
}

func TestLimitFromNeed(t *testing.T) {
	if got := limitFromNeed("每天花销不超过 20 元"); got != 20 {
		t.Fatalf("limit = %d, want 20", got)
	}
	if got := limitFromNeed("没有写金额"); got != 28 {
		t.Fatalf("default limit = %d, want 28", got)
	}
}

func TestPromptIncludesMetricRule(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen, Fallback: true}
	if _, err := svc.Plan(context.Background(), PlanRequest{Need: "每天花销", Metric: "limit"}); err != nil {
		t.Fatalf("Plan: %v", err)
	}
	for _, want := range []string{"限额型", "控制在 {need}"} {
		if !strings.Contains(gen.prompts[0], want) {
			t.Fatalf("prompt missing %q:\n%s", want, gen.prompts[0])
		}
	}
}

func TestCompletionSkipsDifficultyCalibration(t *testing.T) {
	svc := &CustomPlanService{Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{
		Need:   "我想用 3 个月准备考研数学",
		Metric: "completion",
	})
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	for _, skill := range result.Plan.Skills {
		for _, series := range skill.Series {
			if series.End != 1 || series.Steps != 1 {
				t.Fatalf("completion calibrated unexpectedly: %+v", series)
			}
		}
	}
	for _, step := range result.Reasoning {
		if step.Key == "difficulty" {
			t.Fatalf("completion should not have difficulty calibration: %+v", step)
		}
	}
}

func TestPromptIncludesPeriodAndOptionalDeadline(t *testing.T) {
	gen := &fakePlanGenerator{outputs: []string{validPlanJSON}}
	svc := &CustomPlanService{Generator: gen, Fallback: true}
	if _, err := svc.Plan(context.Background(), PlanRequest{
		Need:     "每天阅读",
		Period:   "week",
		Deadline: "2026-12-31",
	}); err != nil {
		t.Fatalf("Plan: %v", err)
	}
	for _, want := range []string{"按周", "截止日期：2026-12-31"} {
		if !strings.Contains(gen.prompts[0], want) {
			t.Fatalf("prompt missing %q:\n%s", want, gen.prompts[0])
		}
	}
}

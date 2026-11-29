package service

import (
	"context"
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
	if _, err := svc.Generate(context.Background(), "读书"); err != nil {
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
	if len(result.Questions) != 3 {
		t.Fatalf("questions = %d, want 3", len(result.Questions))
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
	base := mustTestPlan(t, validPlanJSON)
	svc := &CustomPlanService{Fallback: true}
	result, err := svc.Plan(context.Background(), PlanRequest{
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
	got := result.Plan.Skills[0].Series[0]
	if got.End >= base.Skills[0].Series[0].End {
		t.Fatalf("refined end = %d, base end = %d; want a smaller target", got.End, base.Skills[0].Series[0].End)
	}
	if got.Steps != 4 {
		t.Fatalf("refined steps = %d, want 4", got.Steps)
	}
	if base.Skills[0].Series[0].End != 300 || base.Skills[0].Series[0].Steps != 5 {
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
	if skill.Series[0].End != 30 {
		t.Fatalf("fallback end = %d, want 30", skill.Series[0].End)
	}
	if !strings.Contains(result.Questions[1].Prompt, "数学真题") {
		t.Fatalf("level question should mention skill: %+v", result.Questions[1])
	}
}

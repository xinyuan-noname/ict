package handler

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"ict/server/internal/domain"
	"ict/server/internal/platform/apperr"
	"ict/server/internal/platform/logx"
	"ict/server/internal/service"
)

type generatePlanBody struct {
	Need      string                `json:"need"`
	Mode      string                `json:"mode"`
	Period    string                `json:"period"`
	Deadline  string                `json:"deadline"`
	Scope     string                `json:"scope"`
	SkillName string                `json:"skillName"`
	Unit      string                `json:"unit"`
	Metric    string                `json:"metric"`
	Answers   []domain.PlanAnswer   `json:"answers"`
	BasePlan  *domain.GeneratedPlan `json:"basePlan"`
}

// decodeCustomPlan 允许携带当前草稿，4096 字节不够，单独放宽到 64 KiB。
func decodeCustomPlan(r *http.Request, dst any) error {
	if r.Body == nil {
		return nil
	}
	dec := json.NewDecoder(io.LimitReader(r.Body, 64<<10))
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}

func (s *Server) customPlanGenerate(w http.ResponseWriter, r *http.Request) {
	profile, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	tid := logx.TraceID(r.Context())
	var body generatePlanBody
	if err := decodeCustomPlan(r, &body); err != nil || strings.TrimSpace(body.Need) == "" {
		apperr.WriteCheck(w, apperr.Check001, tid, 0)
		return
	}
	if s.CustomPlans == nil {
		apperr.WriteCheck(w, apperr.Check008, tid, 0)
		return
	}

	body.Need = strings.TrimSpace(body.Need)
	body.Mode = strings.TrimSpace(body.Mode)
	body.Period = strings.ToLower(strings.TrimSpace(body.Period))
	if body.Period != "week" && body.Period != "month" && body.Period != "quarter" {
		body.Period = "day"
	}
	body.Deadline = strings.TrimSpace(body.Deadline)
	body.Scope = strings.TrimSpace(body.Scope)
	body.SkillName = strings.TrimSpace(body.SkillName)
	body.Unit = strings.TrimSpace(body.Unit)
	body.Metric = strings.TrimSpace(body.Metric)
	if len(body.Answers) > 8 {
		body.Answers = body.Answers[:8]
	}
	answers := make([]domain.PlanAnswer, 0, len(body.Answers))
	for _, answer := range body.Answers {
		answer.ID = strings.TrimSpace(answer.ID)
		answer.Key = strings.TrimSpace(answer.Key)
		answer.Label = strings.TrimSpace(answer.Label)
		if answer.ID == "" || answer.Key == "" {
			continue
		}
		answers = append(answers, answer)
	}
	if body.BasePlan != nil {
		base := *body.BasePlan
		if !domain.NormalizeGeneratedPlan(&base) {
			base = domain.GeneratedPlan{}
		}
		if len(base.Skills) > 0 {
			body.BasePlan = &base
		} else {
			body.BasePlan = nil
		}
	}

	result, err := s.CustomPlans.Plan(r.Context(), service.PlanRequest{
		Need:      body.Need,
		Mode:      body.Mode,
		Period:    body.Period,
		Deadline:  body.Deadline,
		Scope:     body.Scope,
		SkillName: body.SkillName,
		Unit:      body.Unit,
		Metric:    body.Metric,
		Answers:   answers,
		BasePlan:  body.BasePlan,
	})
	if err != nil {
		s.Log.Error(r.Context(), "custom plan generation failed", "event", "custom_plan_failed", "userId", profile.UserID, "reason", err.Error())
		apperr.WriteCheck(w, apperr.Check008, tid, 0)
		return
	}
	writeJSON(w, tid, http.StatusOK, map[string]any{
		"plan":      result.Plan,
		"reasoning": result.Reasoning,
		"questions": result.Questions,
		"traceId":   tid,
	})
}

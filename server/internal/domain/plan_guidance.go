package domain

// PlanReasoningStep 是展示给用户的清单规划思路，不是模型的隐式思维链。
// 每一步都对应一个可以解释、可以复核的规划动作。
type PlanReasoningStep struct {
	Key    string `json:"key"`
	Title  string `json:"title"`
	Detail string `json:"detail"`
}

type PlanQuestionOption struct {
	Key   string `json:"key"`
	Label string `json:"label"`
}

type PlanQuestion struct {
	ID      string               `json:"id"`
	Prompt  string               `json:"prompt"`
	Options []PlanQuestionOption `json:"options"`
}

type PlanAnswer struct {
	ID    string `json:"id"`
	Key   string `json:"key"`
	Label string `json:"label"`
}

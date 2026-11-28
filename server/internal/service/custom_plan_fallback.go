package service

import (
	"strings"

	"ict/server/internal/domain"
)

// fallbackPlan 仅在未配置 Ollama 或 Ollama 暂不可用时启用（OLLAMA_FALLBACK=1）。
// 它保证 App 在没有模型的环境里仍能走通“生成清单 -> 预览编辑 -> 展示成就”的链路。
func fallbackPlan(need string) domain.GeneratedPlan {
	type profile struct {
		title  string
		desc   string
		skills []struct {
			name  string
			icon  string
			start int
			end   int
			steps int
		}
	}

	profiles := []profile{
		{
			title: "考研",
			desc:  "按科目拆分的备考清单",
			skills: []struct {
				name  string
				icon  string
				start int
				end   int
				steps int
			}{
				{"数学", "📐", 1, 30, 5},
				{"英语", "📖", 1, 30, 5},
				{"政治", "📰", 1, 20, 4},
			},
		},
		{
			title: "英语",
			desc:  "听、说、读、写分开推进",
			skills: []struct {
				name  string
				icon  string
				start int
				end   int
				steps int
			}{
				{"听力", "🎧", 1, 20, 4},
				{"口语", "🗣️", 1, 20, 4},
				{"阅读", "📖", 1, 20, 4},
				{"写作", "✍️", 1, 10, 3},
			},
		},
		{
			title: "健身",
			desc:  "训练、饮食、恢复三项并行",
			skills: []struct {
				name  string
				icon  string
				start int
				end   int
				steps int
			}{
				{"训练", "🏋️", 1, 30, 5},
				{"饮食", "🥗", 1, 30, 5},
				{"睡眠", "🌙", 1, 30, 5},
			},
		},
		{
			title: "阅读",
			desc:  "阅读、笔记、复盘形成闭环",
			skills: []struct {
				name  string
				icon  string
				start int
				end   int
				steps int
			}{
				{"阅读", "📚", 10, 300, 5},
				{"笔记", "🗒️", 1, 20, 4},
				{"复盘", "📝", 1, 10, 3},
			},
		},
		{
			title: "编程",
			desc:  "编码、项目、复盘持续迭代",
			skills: []struct {
				name  string
				icon  string
				start int
				end   int
				steps int
			}{
				{"编码", "💻", 1, 30, 5},
				{"项目", "🧩", 1, 10, 4},
				{"复盘", "📝", 1, 10, 3},
			},
		},
	}

	selected := profiles[len(profiles)-1]
	title := "行动计划"
	for _, item := range profiles {
		if strings.Contains(need, item.title) {
			selected = item
			title = item.title
			break
		}
	}

	skills := make([]domain.GeneratedSkill, 0, len(selected.skills))
	for _, item := range selected.skills {
		units := map[string]string{"数学": "题", "英语": "篇", "政治": "章", "听力": "篇", "口语": "次", "阅读": "页", "写作": "篇", "训练": "次", "饮食": "天", "睡眠": "天", "笔记": "条", "复盘": "次", "编码": "次", "项目": "个"}
		unit := units[item.name]
		if unit == "" {
			unit = "次"
		}
		skillName := item.name
		skills = append(skills, domain.GeneratedSkill{
			Name: skillName,
			Icon: item.icon,
			Unit: unit,
			Series: []domain.GeneratedSeries{
				{
					ID:          "fallback_" + strings.ToLower(skillName) + "_main",
					Name:        skillName,
					Desc:        "完成 {need} " + unit + skillName,
					Icon:        item.icon,
					Start:       item.start,
					End:         item.end,
					Steps:       item.steps,
					PointsStart: 10,
					PointsEnd:   40,
				},
			},
		})
	}
	if len(skills) == 0 {
		skills = []domain.GeneratedSkill{
			{
				Name: "行动", Icon: "✅", Unit: "次",
				Series: []domain.GeneratedSeries{
					{ID: "fallback_action_main", Name: "行动", Desc: "完成 {need} 次行动", Icon: "✅", Start: 1, End: 20, Steps: 5, PointsStart: 10, PointsEnd: 40},
				},
			},
		}
	}
	return domain.GeneratedPlan{
		Title:       title,
		Icon:        "✨",
		Description: selected.desc,
		Skills:      skills,
	}
}

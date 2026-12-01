import type { PlanQuestion } from '../../api/customPlanApi';

/**
 * 服务端没有返回追问时的兜底问题。
 * 新信息架构下每条 skill 会映射成一条 check，因此问题围绕投入时间、基础、节奏与强度。
 */
export function buildFallbackQuestions(skillName?: string): PlanQuestion[] {
  const name = skillName?.trim();
  return [
    {
      id: 'time',
      prompt: '每天大概能投入多少时间？',
      options: [
        { key: 'lt30', label: '30 分钟以内' },
        { key: '30to60', label: '30–60 分钟' },
        { key: '1to2h', label: '1–2 小时' },
        { key: 'gt2h', label: '2 小时以上' }
      ]
    },
    {
      id: 'level',
      prompt: name ? `目前你对「${name}」的基础如何？` : '目前你的基础如何？',
      options: [
        { key: 'starter', label: '零基础 / 刚开始' },
        { key: 'some', label: '有一些基础' },
        { key: 'solid', label: '比较熟练' }
      ]
    },
    {
      id: 'pace',
      prompt: '你更喜欢哪种推进节奏？',
      options: [
        { key: 'steady', label: '先易后难，稳步推进' },
        { key: 'sprint', label: '集中突破，强度高一点' },
        { key: 'flexible', label: '灵活安排，不设固定节奏' }
      ]
    },
    {
      id: 'intensity',
      prompt: '看完草稿，你觉得这个强度如何？',
      options: [
        { key: 'low', label: '偏低，再加几条' },
        { key: 'fit', label: '合适，按这个来' },
        { key: 'high', label: '偏高，先减几条' }
      ]
    }
  ];
}

import { buildFallbackQuestions } from '../src/features/custom/planGuidance';

describe('AI 追问兜底', () => {
  test('默认给出 4 个问答问题，并带上当前 check 名称', () => {
    const questions = buildFallbackQuestions('数学真题');
    expect(questions.map((item) => item.id)).toEqual(['time', 'level', 'pace', 'intensity']);
    expect(questions[1]?.prompt).toContain('数学真题');
    expect(questions[0]?.options.length).toBeGreaterThanOrEqual(3);
  });

  test('没有名称时使用通用问法', () => {
    const questions = buildFallbackQuestions();
    expect(questions[1]?.prompt).toBe('目前你的基础如何？');
    expect(questions.every((item) => item.options.length >= 3)).toBe(true);
  });

  test('强度问题按 check 数量表述，不再提阶段目标', () => {
    const questions = buildFallbackQuestions('阅读');
    const intensity = questions.find((item) => item.id === 'intensity');
    const labels = intensity?.options.map((option) => option.label).join(' ') ?? '';
    expect(labels).toContain('再加几条');
    expect(labels).toContain('先减几条');
    expect(labels).not.toContain('阶段');
  });
});

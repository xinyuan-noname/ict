import { ApiClient } from './client';
import { clientAllowInsecure, clientBaseUrl } from '../shared/config';
import type { CustomPlan, CustomTargetPeriod } from '../model/customPlan';

export interface PlanReasoningStep {
  key: string;
  title: string;
  detail: string;
}

export interface PlanQuestionOption {
  key: string;
  label: string;
}

export interface PlanQuestion {
  id: string;
  prompt: string;
  options: PlanQuestionOption[];
}

export interface PlanAnswer {
  id: string;
  key: string;
  label: string;
}

export type PlanScope = 'root' | 'skill';

export interface GenerateCustomPlanOptions {
  scope?: PlanScope;
  skillName?: string;
  unit?: string;
  metric?: string;
  period?: CustomTargetPeriod;
  deadline?: string;
  answers?: PlanAnswer[];
  basePlan?: CustomPlan;
}

export interface GenerateCustomPlanResult {
  plan: CustomPlan;
  reasoning: PlanReasoningStep[];
  questions: PlanQuestion[];
  traceId: string;
}

// 只发送服务端 GeneratedPlan 认识的字段，避免 DisallowUnknownFields 拒绝。
function toGeneratedPlanPayload(plan: CustomPlan): Record<string, unknown> {
  return {
    title: plan.title,
    icon: plan.icon,
    description: plan.description,
    skills: plan.skills.map((skill) => ({
      name: skill.name,
      icon: skill.icon,
      unit: skill.unit,
      series: skill.series.map((series) => ({
        id: series.id,
        name: series.name,
        desc: series.desc,
        icon: series.icon,
        start: series.start,
        end: series.end,
        steps: series.steps,
        pointsStart: series.pointsStart,
        pointsEnd: series.pointsEnd,
        object: series.object ?? '',
        method: series.method ?? '',
        actions: series.actions ?? [],
        verify: series.verify ?? ''
      }))
    }))
  };
}

export class CustomPlanApi {
  private readonly client: ApiClient;

  constructor(client?: ApiClient) {
    this.client =
      client ??
      new ApiClient({
        baseUrl: clientBaseUrl(),
        allowInsecure: clientAllowInsecure(),
        timeoutMs: 65000
      });
  }

  async generate(
    token: string,
    need: string,
    options: GenerateCustomPlanOptions = {}
  ): Promise<GenerateCustomPlanResult> {
    const body: Record<string, unknown> = {
      need,
      period: options.period ?? 'day',
      deadline: options.deadline ?? ''
    };
    if (options.scope) {
      body.scope = options.scope;
    }
    if (options.skillName) {
      body.skillName = options.skillName;
    }
    if (options.unit) {
      body.unit = options.unit;
    }
    if (options.metric) {
      body.metric = options.metric;
    }
    if (options.answers?.length) {
      body.answers = options.answers;
    }
    if (options.basePlan) {
      body.basePlan = toGeneratedPlanPayload(options.basePlan);
    }
    const response = await this.client.request<GenerateCustomPlanResult>('/v1/custom-plans/generate', {
      method: 'POST',
      token,
      body
    });
    return {
      ...response.data,
      reasoning: response.data.reasoning ?? [],
      questions: response.data.questions ?? []
    };
  }
}

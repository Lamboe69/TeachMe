import { apiClient } from './client';
import type { AssessmentAnswers, AssessmentOverview } from '../assessment.types';

const BASE = '/api/assessments';
/** Writing or marking a quiz with AI can take a couple of minutes. */
const AI_TIMEOUT = 330_000;

export async function getOverview(): Promise<AssessmentOverview> {
  return (await apiClient.get<AssessmentOverview>(BASE)).data;
}

export async function prepare(unit: string, notes: File[]): Promise<AssessmentOverview> {
  const form = new FormData();
  form.append('unit', unit);
  notes.forEach((file) => form.append('notes', file));
  const { data } = await apiClient.post<AssessmentOverview>(BASE, form, {
    timeout: AI_TIMEOUT,
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function start(id: string): Promise<AssessmentOverview> {
  return (await apiClient.post<AssessmentOverview>(`${BASE}/${id}/start`)).data;
}

export async function discard(id: string): Promise<AssessmentOverview> {
  return (await apiClient.post<AssessmentOverview>(`${BASE}/${id}/discard`)).data;
}

export async function saveAnswers(id: string, payload: AssessmentAnswers): Promise<void> {
  await apiClient.put(`${BASE}/${id}/answers`, payload);
}

export async function submit(id: string, payload: AssessmentAnswers): Promise<AssessmentOverview> {
  return (await apiClient.post<AssessmentOverview>(`${BASE}/${id}/submit`, payload, { timeout: AI_TIMEOUT })).data;
}

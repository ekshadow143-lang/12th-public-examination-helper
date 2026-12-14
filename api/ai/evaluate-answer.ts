import { handleEvaluateAnswer, type ApiRequest, type ApiResponse } from '../../server/handlers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  return handleEvaluateAnswer(req, res);
}

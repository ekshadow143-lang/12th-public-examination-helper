import { handleHealth, type ApiRequest, type ApiResponse } from '../server/handlers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  return handleHealth(req, res);
}

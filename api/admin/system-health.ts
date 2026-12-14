import { handleAdminSystemHealth, type ApiRequest, type ApiResponse } from '../../server/handlers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  return handleAdminSystemHealth(req, res);
}

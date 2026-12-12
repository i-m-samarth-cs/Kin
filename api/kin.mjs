import { handle } from '../server.mjs';

export default function kin(req, res) {
  const url = new URL(req.url, 'https://kin.local');
  return handle(req, res, url.searchParams.get('__kin_path') ?? url.pathname);
}

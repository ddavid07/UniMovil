import { API_BASE_URL } from '../features/account/api-config';
import { NoticesScreen } from '../features/notices/NoticesScreen';

export default function NoticesRoute() {
  return <NoticesScreen apiBaseUrl={API_BASE_URL} />;
}

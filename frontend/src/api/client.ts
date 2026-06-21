import axios, { AxiosError } from 'axios';
import { useAuthStore } from '@/store/auth';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({ baseURL });

api.interceptors.request.use((cfg) => {
  const token = useAuthStore.getState().accessToken;
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

let isRefreshing = false;
let waitQueue: Array<(t: string) => void> = [];

api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const original = err.config!;
    const status = err.response?.status;
    if (status !== 401 || (original as any)._retried) {
      throw err;
    }
    (original as any)._retried = true;

    const { refreshToken, setAccessToken, logout } = useAuthStore.getState();
    if (!refreshToken) { logout(); throw err; }

    if (isRefreshing) {
      return new Promise((resolve) => {
        waitQueue.push((newTok) => {
          original.headers!.Authorization = `Bearer ${newTok}`;
          resolve(api(original));
        });
      });
    }

    isRefreshing = true;
    try {
      const res = await axios.post(`${baseURL}/auth/refresh`, { refresh_token: refreshToken });
      const newTok = res.data.access_token as string;
      setAccessToken(newTok);
      waitQueue.forEach((fn) => fn(newTok));
      waitQueue = [];
      original.headers!.Authorization = `Bearer ${newTok}`;
      return api(original);
    } catch (e) {
      logout();
      throw e;
    } finally {
      isRefreshing = false;
    }
  },
);

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api.js';
import { authApi } from './authApi.js';
import { AuthContext } from './authContext.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const csrfTokenRef = useRef(null);

  const clearSession = useCallback(() => {
    csrfTokenRef.current = null;
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const currentUser = await authApi.getMe();
      setUser(currentUser);
      if (!currentUser) {
        csrfTokenRef.current = null;
      }
      return currentUser;
    } catch {
      clearSession();
      return null;
    }
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const currentUser = await authApi.getMe();
        if (active) {
          setUser(currentUser);
          if (!currentUser) csrfTokenRef.current = null;
        }
      } catch {
        if (active) {
          csrfTokenRef.current = null;
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const ensureCsrfToken = useCallback(async () => {
    if (csrfTokenRef.current) return csrfTokenRef.current;
    const token = await authApi.getCsrf();
    csrfTokenRef.current = token;
    return token;
  }, []);

  const withCsrf = useCallback(async (requestFn) => {
    try {
      let token = await ensureCsrfToken();
      try {
        return await requestFn(token);
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          token = await authApi.getCsrf();
          csrfTokenRef.current = token;
          return await requestFn(token);
        }
        throw err;
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
      }
      throw err;
    }
  }, [clearSession, ensureCsrfToken]);

  const login = useCallback(async ({ email, password }) => {
    const result = await authApi.login({ email, password });
    csrfTokenRef.current = result.csrfToken;
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const registeredUser = await authApi.register({ name, email, password });
    try {
      const session = await authApi.login({ email, password });
      csrfTokenRef.current = session.csrfToken;
      setUser(session.user ?? registeredUser);
      return { user: session.user ?? registeredUser, loggedIn: true };
    } catch {
      return { user: registeredUser, loggedIn: false };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await withCsrf((token) => authApi.logout(token));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        throw err;
      }
    } finally {
      clearSession();
    }
  }, [clearSession, withCsrf]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshSession,
        clearSession,
        withCsrf,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

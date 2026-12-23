import axios from "axios";

let identityPromise;

export function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (identityPromise) return identityPromise;

  identityPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      identityPromise = undefined;
      reject(new Error("Google sign-in is unavailable."));
    };
    const timeout = setTimeout(fail, 15000);
    script.onerror = fail;
    script.onload = () => {
      if (!window.google?.accounts?.id) return fail();
      clearTimeout(timeout);
      resolve(window.google.accounts.id);
    };
    document.head.appendChild(script);
  });
  return identityPromise;
}

export function exchangeGoogleCredential(apiBase, response, challenge) {
  if (typeof response?.credential !== "string" || !response.credential || !challenge) {
    return Promise.reject(new Error("Google sign-in is unavailable."));
  }
  return axios.post(`${apiBase}/api/auth/google`, {
    credential: response.credential,
    challenge,
  });
}

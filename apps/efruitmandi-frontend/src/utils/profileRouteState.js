const DEFAULT_AUTH_REDIRECT = Object.freeze({
  from: "/profile-dashboard",
  requiredProfile: "",
});

export const readProfileRouteState = (state, search = "") => {
  const deliveryTarget = new URLSearchParams(search).get("from") === "/delivery" ? "/delivery" : "";
  const queryMode = new URLSearchParams(search).get("mode");
  const routeState = state && typeof state === "object" ? state : {};
  const stateMode = routeState.mode === "signup" || routeState.mode === "login"
    ? routeState.mode
    : "";
  const explicitMode = stateMode || (queryMode === "signup" || queryMode === "login" ? queryMode : "");
  const message = typeof routeState.message === "string"
    ? routeState.message.trim()
    : "";

  return {
    mode: explicitMode || "login",
    hasExplicitMode: Boolean(explicitMode),
    redirect: {
      from: routeState.from || deliveryTarget || DEFAULT_AUTH_REDIRECT.from,
      requiredProfile:
        routeState.requiredProfile || DEFAULT_AUTH_REDIRECT.requiredProfile,
    },
    hasRedirectTarget: Boolean(routeState.from || deliveryTarget || routeState.requiredProfile),
    notice: {
      type: message ? "error" : "",
      text: message,
    },
    shouldConsume: Boolean(message),
  };
};

export const consumedProfileRouteState = null;

import { MOBILE_VIEW_QUERY } from "./viewportQueries";
import { useMatchMedia } from "./useMatchMedia";

export function useMobileView(): boolean {
  return useMatchMedia(MOBILE_VIEW_QUERY);
}

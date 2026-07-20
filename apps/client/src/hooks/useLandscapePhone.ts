import { LANDSCAPE_PHONE_QUERY } from "./viewportQueries";
import { useMatchMedia } from "./useMatchMedia";

export function useLandscapePhone(): boolean {
  return useMatchMedia(LANDSCAPE_PHONE_QUERY);
}

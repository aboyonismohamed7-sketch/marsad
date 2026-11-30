// Stand-in for next/navigation in the single-file build. The app keeps its current path in window.__marsadPath.
export const usePathname = () => (typeof window === 'undefined' ? '/ar' : (window as unknown as { __marsadPath?: string }).__marsadPath ?? '/ar');
export const notFound = () => {
  throw new Error('not found');
};

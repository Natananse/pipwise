/** Shared clearance keeps floating navigation away from screen actions. */
export const navigationLayout = {
  wideBreakpoint: 1050,
  railWidth: 108,
  dockHeight: 70,
  compactDockHeight: 52,
  dockBottomGap: 12,
  dockSideGap: 16,
};

export const tabBarClearance = (bottomInset: number, compact = false) =>
  (compact ? navigationLayout.compactDockHeight : navigationLayout.dockHeight) + navigationLayout.dockBottomGap + bottomInset;

type BottomClearance = {
  bottomInset: number;
  wide: boolean;
  tabRoute: boolean;
  landscape?: boolean;
};

function bottomObstruction({ bottomInset, wide, tabRoute, landscape }: BottomClearance) {
  return tabRoute && !wide ? tabBarClearance(bottomInset, landscape) : bottomInset;
}

/** Standalone screens and wide side rails reserve only the system bottom inset. */
export function contentBottomPadding({ bottomInset, wide, tabRoute, landscape, contentGap = 20, footerHeight = 0, footerGap = 10 }: BottomClearance & {
  contentGap?: number;
  footerHeight?: number;
  footerGap?: number;
}) {
  return bottomObstruction({ bottomInset, wide, tabRoute, landscape }) + contentGap
    + (footerHeight > 0 ? footerHeight + footerGap : 0);
}

/** A floating action stays above whichever bottom obstruction is actually shown. */
export function floatingFooterBottom({ bottomInset, wide, tabRoute, landscape, gap = 10 }: BottomClearance & { gap?: number }) {
  return bottomObstruction({ bottomInset, wide, tabRoute, landscape }) + gap;
}

/** Change icon contrast after the new surface covers the entire top icon band. */
export function scrolledSurfaceAtTop({ scrollOffset, surfaceTop }: { scrollOffset: number; surfaceTop: number }) {
  return scrollOffset >= Math.max(0, surfaceTop);
}

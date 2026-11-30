/**
 * Thin adapter around Forge's Custom UI bridge.
 *
 * All calls are defensive: when the frontend is opened in a normal browser tab
 * (for local design review) the bridge is unavailable, so the app reports that
 * it must be opened from Jira instead of pretending to be signed in.
 */

export type ForgeViewer = {
  isForge: boolean;
  displayName?: string;
  email?: string;
  accountId?: string;
  locale?: string;
  timezone?: string;
  cloudId?: string;
};

type ForgeContextShape = {
  accountId?: string;
  cloudId?: string;
  locale?: string;
  timezone?: string;
  extension?: { user?: { displayName?: string; email?: string } };
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), ms);
    }),
  ]).catch(() => null);
}

export async function getForgeViewer(): Promise<ForgeViewer> {
  // The bridge initializes at import time and requires an Atlassian iframe.
  // Keep standalone previews independent of it, including during bootstrap.
  if (window.self === window.top) return { isForge: false };
  try {
    const { view } = await import('@forge/bridge');
    const context = await withTimeout(
      view.getContext() as unknown as Promise<ForgeContextShape>,
      1500,
    );

    if (!context) return { isForge: false };

    return {
      isForge: true,
      displayName: context.extension?.user?.displayName,
      email: context.extension?.user?.email,
      accountId: context.accountId,
      locale: context.locale,
      timezone: context.timezone,
      cloudId: context.cloudId,
    };
  } catch {
    return { isForge: false };
  }
}

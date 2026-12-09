// Side effects the app attaches to tool results, kept out of tools.js so the tools stay plain
// (and testable without Forge storage). src/agent/index.js sets them on Forge.
export const hooks = {
  // A decision draft was created for a work item: the panel and the overview show it as the
  // work item's exception request.
  draftCreated: async () => {},
  // The agent recorded its verdict on a work item (#55).
  verdictRecorded: async () => {},
};

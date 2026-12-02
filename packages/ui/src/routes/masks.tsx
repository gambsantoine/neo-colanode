import { createRouteMask } from '@tanstack/react-router';

import { collections } from '@colanode/ui/collections';
import { routeTree } from '@colanode/ui/routes';

export const workspaceRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId',
  to: '/$workspaceId',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceHomeRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/home',
  to: '/$workspaceId/home',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const nodeRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/$nodeId',
  to: '/$workspaceId/$nodeId',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceSettingsRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/settings',
  to: '/$workspaceId/settings',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceUsersRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/users',
  to: '/$workspaceId/users',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceUploadsRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/uploads',
  to: '/$workspaceId/uploads',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceDownloadsRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/downloads',
  to: '/$workspaceId/downloads',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsPlantUmlRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/plantuml',
  to: '/$workspaceId/tools/plantuml',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsMermaidRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/mermaid',
  to: '/$workspaceId/tools/mermaid',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsDrawioRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/drawio',
  to: '/$workspaceId/tools/drawio',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsJsonRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/json',
  to: '/$workspaceId/tools/json',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsQrCodeRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/qrcode',
  to: '/$workspaceId/tools/qrcode',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsPasswordRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/password',
  to: '/$workspaceId/tools/password',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsEncoderRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/encoder',
  to: '/$workspaceId/tools/encoder',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const workspaceToolsImageRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/tools/image',
  to: '/$workspaceId/tools/image',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const accountSettingsRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/account',
  to: '/$workspaceId/account',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const accountLogoutRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/logout',
  to: '/$workspaceId/logout',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const appAppearanceRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/appearance',
  to: '/$workspaceId/appearance',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const infoRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/info',
  to: '/$workspaceId/info',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
    };
  },
});

export const modalNodeRouteMask = createRouteMask({
  routeTree: routeTree,
  from: '/workspace/$userId/$nodeId/modal/$modalNodeId',
  to: '/$workspaceId/$nodeId',
  params: (ctx) => {
    const workspace = collections.workspaces.get(ctx.userId);
    return {
      workspaceId: workspace?.workspaceId ?? 'unknown',
      nodeId: ctx.modalNodeId,
    };
  },
});

export const routeMasks = [
  workspaceRouteMask,
  workspaceHomeRouteMask,
  nodeRouteMask,
  modalNodeRouteMask,
  workspaceSettingsRouteMask,
  workspaceUsersRouteMask,
  workspaceUploadsRouteMask,
  workspaceDownloadsRouteMask,
  workspaceToolsPlantUmlRouteMask,
  workspaceToolsMermaidRouteMask,
  workspaceToolsDrawioRouteMask,
  workspaceToolsJsonRouteMask,
  workspaceToolsQrCodeRouteMask,
  workspaceToolsPasswordRouteMask,
  workspaceToolsEncoderRouteMask,
  workspaceToolsImageRouteMask,
  accountSettingsRouteMask,
  accountLogoutRouteMask,
  appAppearanceRouteMask,
  infoRouteMask,
];

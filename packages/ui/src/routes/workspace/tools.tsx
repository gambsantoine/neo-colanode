import { createRoute, redirect } from '@tanstack/react-router';

import { DiagramToolContainer } from '@colanode/ui/components/tools/diagrams/diagram-tool-container';
import { DiagramToolTab } from '@colanode/ui/components/tools/diagrams/diagram-tool-tab';
import { DrawioToolContainer } from '@colanode/ui/components/tools/drawio/drawio-tool-container';
import { EncoderToolContainer } from '@colanode/ui/components/tools/encoder/encoder-tool-container';
import { EncoderToolTab } from '@colanode/ui/components/tools/encoder/encoder-tool-tab';
import { ImageToolContainer } from '@colanode/ui/components/tools/image/image-tool-container';
import { ImageToolTab } from '@colanode/ui/components/tools/image/image-tool-tab';
import { JsonToolContainer } from '@colanode/ui/components/tools/json/json-tool-container';
import { PasswordToolContainer } from '@colanode/ui/components/tools/password/password-tool-container';
import { PasswordToolTab } from '@colanode/ui/components/tools/password/password-tool-tab';
import { QrCodeToolContainer } from '@colanode/ui/components/tools/qr-code/qr-code-tool-container';
import { ToolTab } from '@colanode/ui/components/tools/tool-tab';
import {
  drawioLanguage,
  mermaidLanguage,
  plantUmlLanguage,
} from '@colanode/ui/lib/diagram-languages';
import { getWorkspaceUserId } from '@colanode/ui/routes/utils';
import {
  workspaceRoute,
  workspaceMaskRoute,
} from '@colanode/ui/routes/workspace';

export const workspaceToolsPlantUmlRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/plantuml',
  component: () => (
    <DiagramToolContainer key="plantuml" language={plantUmlLanguage} />
  ),
  context: () => {
    return {
      tab: <DiagramToolTab language={plantUmlLanguage} />,
    };
  },
});

export const workspaceToolsPlantUmlMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/plantuml',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/plantuml',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsPasswordRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/password',
  component: PasswordToolContainer,
  context: () => {
    return {
      tab: <PasswordToolTab />,
    };
  },
});

export const workspaceToolsPasswordMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/password',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/password',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsMermaidRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/mermaid',
  component: () => (
    <DiagramToolContainer key="mermaid" language={mermaidLanguage} />
  ),
  context: () => {
    return {
      tab: <DiagramToolTab language={mermaidLanguage} />,
    };
  },
});

export const workspaceToolsMermaidMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/mermaid',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/mermaid',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsDrawioRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/drawio',
  component: DrawioToolContainer,
  context: () => {
    return {
      tab: <DiagramToolTab language={drawioLanguage} />,
    };
  },
});

export const workspaceToolsDrawioMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/drawio',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/drawio',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsJsonRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/json',
  component: JsonToolContainer,
  context: () => {
    return {
      tab: <ToolTab id="json" name="JSON / YAML" />,
    };
  },
});

export const workspaceToolsJsonMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/json',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/json',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsQrCodeRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/qrcode',
  component: QrCodeToolContainer,
  context: () => {
    return {
      tab: <ToolTab id="qrcode" name="QR code" />,
    };
  },
});

export const workspaceToolsQrCodeMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/qrcode',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/qrcode',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsEncoderRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/encoder',
  component: EncoderToolContainer,
  context: () => {
    return {
      tab: <EncoderToolTab />,
    };
  },
});

export const workspaceToolsEncoderMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/encoder',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/encoder',
        params: { userId },
        replace: true,
      });
    }
  },
});

export const workspaceToolsImageRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools/image',
  component: ImageToolContainer,
  context: () => {
    return {
      tab: <ImageToolTab />,
    };
  },
});

export const workspaceToolsImageMaskRoute = createRoute({
  getParentRoute: () => workspaceMaskRoute,
  path: '/tools/image',
  component: () => null,
  beforeLoad: (ctx) => {
    const userId = getWorkspaceUserId(ctx.params.workspaceId);
    if (userId) {
      throw redirect({
        to: '/workspace/$userId/tools/image',
        params: { userId },
        replace: true,
      });
    }
  },
});

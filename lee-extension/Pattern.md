# Pattern - Lee Assistant Frontend

This document outlines the high-level architecture, module structure, and coding patterns of the Lee Assistant UI (`lee-extension`). It acts as a reference point for ensuring consistency and reusability when expanding frontend capabilities.

## Architecture Guidelines

- **Framework**: React via Vite. Plasmo for Extension
- **Routing**: Handled via a custom `RoutingContext.tsx`. Do not use react-router directly; rely on `useRouting` instead.
- **State Management**:
  - Global UI state typically lives in context wrappers (`DashboardContext`, `RoutingContext`).
  - Server state, including data fetching and mutations, is tightly coupled with `@tanstack/react-query`.
- **Styling**: Tailwind CSS, relying heavily on the primitives detailed in `DESIGN.md`. All custom design updates must map closely to the premium look of the Lee Assistant brand (e.g. glassmorphism `bg-white/50 backdrop-blur-sm`, primary fonts like `Outfit`, and specific color maps like `text-brand-indigo`).

## Directory Structure Overview

### 1. `Shared/` Directory

This is the core library of the frontend extension. By default, always look here for existing components or logic rather than building them from scratch in local route folders.

**a) `Shared/UI`**: Contains generic UI atoms and molecules.

- _Components_: `Button`, `Avatar`, `Tag`, `Input`, `Resizer`, `ChatMessages`.
- _Pattern_: `Resizer` is specifically used to handle dynamic max-height auto-scaling for text inputs and dropdown menus.

**b) `Shared/Hooks`**: Encapsulates specific domain logic, external integrations, and abstractions.

- _Examples_:
  - `useConversationV2`: Manages the API calls, tanstack querying, and mutations for specific active chat sessions.
  - `useAudioRecorder`: Reusable boilerplate for MediaStream voice captures.
  - `useOpportunities`: Data hook for fetching global lists.
- _Pattern_: Try to house backend integrations behind named `useX` custom hooks rather than calling them ad-hoc inside a component.

**c) `Shared/Api`**: HTTP clients and DTO mapping.

- _Files_: `chat.api.ts`, `client.api.ts`, etc.
- _Pattern_: Group API functions logically by domain.

### 2. `routes/` Directory

Represents the core application views map.

**a) `routes/Dashboard/`**: Contains core experiences like the `Opportunities` list.

- Feature subcomponents belong inside a `subComponents/` directory dedicated to that specific route, isolating route-specific complexity from the global `Shared/` pool.

**b) `routes/ChatScreen/`**: Houses the chat-centric pages, including chat input, messaging bubbles, and specific header toolings.

## Backends

_(Backend services and microservice architecture details will be documented here at a later time. Currently left blank.)_

# Design System - Lee Assistant UI

This document outlines the design principles and component rules established for the Lee Assistant dashboard, specifically derived from the **Opportunities Filter Bar** redesign. Use these guidelines for future component developments and refactoring.

## Core Principles

- **Professional Aesthetics**: Use uppercase, tracking-tight, bold text for secondary identifiers (section headers, subtle buttons).
- **Native-Like feel**: Leverage backdrop blurring (`backdrop-blur-sm`) and semi-transparent backgrounds (`bg-white/50`) to create a modern, layered feel.
- **Information Hierarchy**: Use color and size carefully to guide the eye. Primary actions should be clear, while utility actions (like "Sort" or "Clear") should be subtle.

## Typography

- **Primary Font**: `Outfit` — A modern geometric sans-serif that provides a premium, tech-forward look.
- **Fallback Hierarchy**: `Outfit` > `Inter` > `sans-serif`.
- **Key usage**: Applied globally via `font-sans` to all UI elements.

## Component Specifications

### 1. Section Header / Micro-Labels

Use these for labeling groups of items or sections within a container.

- **Text**: `text-micro font-bold uppercase tracking-wider`
- **Color**: `text-brand-gray`
- **Icon**: Pair with a small icon (usually `w-3.5 h-3.5`) in the same color for visual balance.

### 2. Interactive Pill Buttons

Used for multi-choice filters or category selections.

- **Shape**: `rounded-full` (fully pill-shaped)
- **At Rest**: `bg-brand-gray-light text-brand-gray hover:bg-gray-100`
- **Active State**: Use a strong theme color (e.g., `bg-brand-indigo text-white`) with a matching faint ring (`ring-2 ring-brand-indigo/20`).
- **Typography**: `text-xs font-medium`

### 3. Indicator Dots

Used to signal activity or state without taking much space.

- **Size**: `h-2 w-2` (8px)
- **Styling**: `rounded-full bg-brand-rose border border-white`
- **Placement**: Usually placed absolutely in the top-right corner of an icon or relative container.

### 4. Utility / Utility Actions

Used for secondary toggles or cleanup actions.

- **Typography**: `text-micro font-bold uppercase tracking-tight`
- **Interaction**: Transition colors on hover (e.g., `text-brand-gray hover:text-gray-600`).
- **Icons**: Simple 2px stroke icons at `w-3 h-3` size.

### 5. Layout Containers

Used for menus, sub-sections, and floating toolbars.

- **Background**: `bg-white/50 backdrop-blur-sm`
- **Border**: `border border-gray-100`
- **Shadow**: `shadow-sm`
- **Animation**: Use subtle entry animations (e.g., Lucide's `animate-in fade-in slide-in-from-top-1`).

## Backgrounds & Surfaces

- **Main Dashboard / Chat Background**: Use a subtle gradient to provide depth.
  - **Class**: `bg-gradient-to-br from-gray-50 to-gray-100`
- **Surface Layer**: Use white with partial opacity and blur for headers and cards.
  - **Class**: `bg-white/80 backdrop-blur-sm`

## Markdown & Content Readability

- **Typography Color**: Default markdown text should use a high-contrast color for readability.
  - **Base Text**: `gray-800` or `gray-700`
  - **Headings**: `gray-900`
  - **Links**: `brand-indigo` (or `indigo-600`)
- **Containers**: Use standard Tailwind `prose` classes with the following modifiers:
  - `prose-sm` for compact chat-like displays.
  - `max-w-none` to allow full-width responsiveness.
  - `break-words` to handle long URLs or identifiers gracefully.

## Color Palettes

- **Brand Indigo**: `bg-brand-indigo` / `text-brand-indigo` (Main Actions / Status)
- **Brand Emerald**: `bg-brand-emerald` / `text-brand-emerald` (Sources / Positive States)
- **Brand Rose**: `bg-brand-rose` / `text-brand-rose` (Filters Active / Deletion / Warnings)
- **Brand Gray**: `text-brand-gray` / `bg-brand-gray-light` (Secondary Details / Surfaces)

import type { WidgetSpec, WidgetType } from './schema';

export interface BodyProps<T extends WidgetType> {
  spec: Extract<WidgetSpec, { type: T }>;
  createdAt: string;
  onChange: (spec: WidgetSpec) => void;
}

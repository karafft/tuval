import { ChartWidget } from './chart/ChartWidget';
import { ClockWidget } from './clock/ClockWidget';
import { CountdownWidget } from './countdown/CountdownWidget';
import { CounterWidget } from './counter/CounterWidget';
import { LinkWidget } from './link/LinkWidget';
import { NoteWidget } from './note/NoteWidget';
import type { WidgetSpec } from './schema';
import { TodoWidget } from './todo/TodoWidget';
import { WeatherWidget } from './weather/WeatherWidget';

interface Props {
  spec: WidgetSpec;
  createdAt: string;
  onChange: (spec: WidgetSpec) => void;
}

export function WidgetBody({ spec, ...rest }: Props) {
  switch (spec.type) {
    case 'note':
      return <NoteWidget spec={spec} {...rest} />;
    case 'todo':
      return <TodoWidget spec={spec} {...rest} />;
    case 'countdown':
      return <CountdownWidget spec={spec} {...rest} />;
    case 'link':
      return <LinkWidget spec={spec} {...rest} />;
    case 'clock':
      return <ClockWidget spec={spec} {...rest} />;
    case 'weather':
      return <WeatherWidget spec={spec} {...rest} />;
    case 'chart':
      return <ChartWidget spec={spec} {...rest} />;
    case 'counter':
      return <CounterWidget spec={spec} {...rest} />;
  }
}

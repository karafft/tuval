import { ArrowUpRight } from '@phosphor-icons/react';
import type { BodyProps } from '../types';
import './link.css';

/** Başlık ile adresi karşılaştırırken protokol, "www." ve sondaki eğik çizgi sayılmaz. */
const bare = (address: string) => address.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

export function LinkWidget({ spec }: BodyProps<'link'>) {
  const { hostname, pathname } = new URL(spec.url);
  const title = bare(spec.title);
  const wholeInTitle = title === bare(spec.url);
  const host = !wholeInTitle && title !== bare(hostname) ? hostname.replace(/^www\./, '') : null;
  const path = !wholeInTitle && pathname !== '/' ? pathname : null;
  return (
    <a className="link" href={spec.url} target="_blank" rel="noopener noreferrer">
      <span>
        {host && <b>{host}</b>}
        {path && <small>{path}</small>}
      </span>
      <ArrowUpRight aria-hidden />
      <span className="visually-hidden">{!host && !path && `${spec.title} `}(yeni sekmede açılır)</span>
    </a>
  );
}

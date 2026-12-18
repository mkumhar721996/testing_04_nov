import type { DefectListItem, Status } from '../../api/defects';
import { useDefectList } from './useDefectList';

const STATUS_ORDER: Status[] = [
  'New',
  'Triaged',
  'In progress',
  'Resolved',
  'Verified',
  'Closed',
  'Rejected',
];

const SEVERITY_BADGE: Record<string, string> = {
  Critical: 'badge badge-danger',
  Major: 'badge badge-warning',
};

const openDefect = (id: string) => window.location.assign(`/items/${encodeURIComponent(id)}`);

interface Props {
  onOpen?: (id: string) => void;
}

export function DefectList({ onOpen = openDefect }: Props) {
  const { query, data, phase, applied, change, clear, retry } = useDefectList();

  return (
    <div className="stack">
      <div className="head-row">
        <h1>Defects</h1>
      </div>

      {data && (
        <div className="counts" role="group" aria-label="Defect counts">
          <div className="card count-tile total">
            <span className="num">{data.counts.total}</span>
            <span className="text-sm text-muted">Total defects</span>
          </div>
          {STATUS_ORDER.map((s) => (
            <div className="card count-tile" key={s}>
              <span className="num">{data.counts.byStatus[s] ?? 0}</span>
              <span className="text-sm text-muted">{s}</span>
            </div>
          ))}
        </div>
      )}

      <div className="filter-bar" role="search">
        <SelectField
          label="Status"
          value={query.status}
          onChange={(status) => change({ status })}
          options={STATUS_ORDER.map((s) => ({ value: s, text: s }))}
        />
        <SelectField
          label="Component"
          value={query.componentId}
          onChange={(componentId) => change({ componentId })}
          options={(data?.facets.components ?? []).map((c) => ({
            value: c.id,
            text: c.retired ? `${c.name} (retired)` : c.name,
          }))}
        />
        <SelectField
          label="Owner"
          value={query.ownerId}
          onChange={(ownerId) => change({ ownerId })}
          options={(data?.facets.owners ?? []).map((o) => ({ value: o.id, text: o.name }))}
        />
        <SelectField
          label="Severity"
          value={query.severity}
          onChange={(severity) => change({ severity })}
          options={(data?.facets.severities ?? []).map((s) => ({ value: s, text: s }))}
        />
        <div className="field search">
          <label htmlFor="defect-search">Search defects</label>
          <input
            className="input"
            id="defect-search"
            type="search"
            placeholder="Title or description"
            autoComplete="off"
            value={query.q}
            onChange={(e) => change({ q: e.target.value })}
          />
        </div>
        {applied && (
          <button type="button" className="btn btn-ghost" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>

      {phase === 'error' && (
        <div className="state-pad">
          <div className="alert alert-danger" role="alert">
            The defects could not be loaded. Check your connection, then try again.
          </div>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {phase === 'loading' && (
        <div className="list-wrap" role="status" aria-label="Loading defects">
          {[0, 1, 2].map((i) => (
            <div className="skel-row" key={i}>
              <div className="skeleton" style={{ flex: 3 }} />
              <div className="skeleton" style={{ flex: 1 }} />
              <div className="skeleton" style={{ flex: 1 }} />
            </div>
          ))}
        </div>
      )}

      {phase === 'ready' && data && (
        <>
          <p className="result-note text-sm text-muted" role="status" aria-live="polite">
            Showing {data.defects.length} of {data.counts.total} defects
          </p>
          <div className="list-wrap">
            {data.defects.length === 0 ? (
              <div className="empty-state">
                <h3>No defects match these filters</h3>
                <p>Nothing matches the search and filters you set. Clear them to see all defects.</p>
                <button type="button" className="btn btn-primary" onClick={clear}>
                  Clear filters
                </button>
              </div>
            ) : (
              <DefectTable defects={data.defects} onOpen={onOpen} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SelectField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; text: string }[];
}) {
  const id = `defect-filter-${props.label.toLowerCase()}`;
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      <select
        className="input"
        id={id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        <option value="">{props.label}: all</option>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.text}
          </option>
        ))}
      </select>
    </div>
  );
}

function DefectTable({
  defects,
  onOpen,
}: {
  defects: DefectListItem[];
  onOpen: (id: string) => void;
}) {
  return (
    <table className="defects">
      <thead>
        <tr>
          <th scope="col">Defect</th>
          <th scope="col">Component</th>
          <th scope="col">Owner</th>
          <th scope="col">Severity</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {defects.map((d) => (
          <tr key={d.id} onClick={() => onOpen(d.id)}>
            <td>
              <span className="defect-id">{d.key}</span>
              <br />
              <a
                className="defect-link"
                href={`/items/${encodeURIComponent(d.id)}`}
                onClick={(e) => {
                  // A plain click opens through the row handler; modified clicks keep the browser's own.
                  if (e.metaKey || e.ctrlKey || e.shiftKey) e.stopPropagation();
                  else e.preventDefault();
                }}
              >
                {d.title}
              </a>
              <span className="snippet">{d.description}</span>
            </td>
            <td data-label="Component">
              {d.componentName ? d.componentName + (d.componentRetired ? ' (retired)' : '') : ''}
            </td>
            <td data-label="Owner">{d.ownerName ?? ''}</td>
            <td data-label="Severity">
              {d.severity && <span className={SEVERITY_BADGE[d.severity] ?? 'badge'}>{d.severity}</span>}
            </td>
            <td data-label="Status">
              <span className="badge">{d.status}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

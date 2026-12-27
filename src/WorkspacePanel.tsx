import { useState } from 'react'
import { Boxes, ChevronRight, FolderTree, Package, Search } from 'lucide-react'
import { metrics, type Report } from './engine'
import { combined, scopes } from './workspace'

type Props = { root: Report; current: Report; select: (r: Report) => void }
function status(r: Report) {
  const m = metrics(r)
  return m.failed ? 'Failed' : m.warnings ? 'Warning' : m.total ? 'Passed' : 'Skipped'
}

export function PackageBar({ root, current, select, open }: { open: () => void } & Props) {
  const packages = scopes(root)
  const first = packages.slice(0, 4)
  if (!first.includes(current)) first[3] = current
  return (
    <div className="packageBar">
      <button className="mapButton" onClick={open}>
        <Boxes size={17} />
        Workspace map <span className="counter">{packages.length}</span>
      </button>
      <div className="paths">
        {first.map((item) => (
          <button
            key={item.name + (item === root ? ' root' : '')}
            className={'path ' + status(item)}
            aria-pressed={item === current}
            onClick={() => select(item)}
            title={item.name + ' · ' + status(item)}
          >
            <i />
            <span>{item === root ? 'Root' : item.name}</span>
          </button>
        ))}
        {packages.length > 4 && (
          <button className="more" onClick={open}>
            +{packages.length - 4}
          </button>
        )}
      </div>
    </div>
  )
}
export function PackageMap({ root, current, select }: Props) {
  const [search, setSearch] = useState('')
  const all = scopes(root)
  const m = metrics(combined(root))
  const shown = all.filter((p) =>
    (p === root ? 'Root ' + p.name : p.name).toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <div className="workspaceMap">
      <div className="overviewLine">
        <div>
          <strong>{m.score}%</strong>
          <span>Workspace readiness</span>
        </div>
        <div>
          <strong>{m.failed}</strong>
          <span>Failed</span>
        </div>
        <div>
          <strong>{m.warnings}</strong>
          <span>Warnings</span>
        </div>
      </div>
      {all.length > 6 && (
        <label className="packageSearch">
          <Search size={16} />
          <input
            placeholder="Find a package…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}
      <p>
        Select a package to inspect its checks. Shared tools and install checks appear at the root.
      </p>
      {shown.map((p) => {
        const data = metrics(p)
        return (
          <button
            key={p === root ? '.' : p.name}
            className="packageItem"
            aria-pressed={p === current}
            onClick={() => select(p)}
          >
            <span className="mark">
              {p === root ? <FolderTree size={20} /> : <Package size={20} />}
            </span>
            <div className="packageLabel">
              <strong>{p === root ? 'Root' : p.name}</strong>
              <div className="segments" aria-hidden="true">
                {p.checks.map((c) => (
                  <i className={c.status} key={c.id} />
                ))}
              </div>
              <span>
                {data.passed}/{data.total} passed
                {data.failed ? ' · ' + data.failed + ' failed' : ''}
                {data.warnings
                  ? ' · ' + data.warnings + ' warning' + (data.warnings > 1 ? 's' : '')
                  : ''}
                {p.checks.length > data.total
                  ? ' · ' + (p.checks.length - data.total) + ' skipped'
                  : ''}
              </span>
            </div>
            <b>{data.score}%</b>
            <ChevronRight size={16} />
          </button>
        )
      })}
      {!shown.length && <p>No matching packages.</p>}
    </div>
  )
}

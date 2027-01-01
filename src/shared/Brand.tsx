import './Brand.css'

type BrandProps = { compact?: boolean }

export default function Brand({ compact = false }: BrandProps) {
  return (
    <span className={`brand ${compact ? 'brand--compact' : ''}`} aria-label="Orca">
      <span className="brand__mark" aria-hidden="true"><span /></span>
      <span className="brand__name">orca</span>
    </span>
  )
}

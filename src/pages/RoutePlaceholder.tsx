type RoutePlaceholderProps = {
  title: string
}

export default function RoutePlaceholder({ title }: RoutePlaceholderProps) {
  return (
    <main style={{ maxWidth: 720, margin: '80px auto', padding: '0 24px' }}>
      <p style={{ color: 'var(--accent-text)', fontWeight: 700 }}>Orca</p>
      <h1>{title}</h1>
      <p style={{ color: 'var(--muted)' }}>Маршрут подготовлен. Экран будет реализован на следующем этапе.</p>
    </main>
  )
}

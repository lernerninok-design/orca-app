import AppRouter from './router.tsx'
import { AuthProvider } from '../features/auth/AuthProvider.tsx'

export default function App() {
  return <AuthProvider><AppRouter /></AuthProvider>
}

import type { AuthError } from '@supabase/supabase-js'

export function authErrorText(error: AuthError, fallback: string) {
  switch (error.code) {
    case 'invalid_credentials': return 'Неверный email или пароль. Проверьте данные и попробуйте снова.'
    case 'email_not_confirmed': return 'Подтвердите email по ссылке из письма, затем войдите.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Слишком много попыток. Подождите и попробуйте ещё раз.'
    case 'weak_password': return 'Пароль не соответствует требованиям сервиса. Выберите другой пароль.'
    case 'same_password': return 'Новый пароль должен отличаться от прежнего.'
    default: return fallback
  }
}

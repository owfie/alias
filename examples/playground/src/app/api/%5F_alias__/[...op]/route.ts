import { createAliasHandler } from '@alias-is/next'
import config from '@/alias.config'

export const { GET, POST } = createAliasHandler(config)

/**
 * O que vem do Worker, igual no site e nas apps.
 *
 * A variável é um URL público, não um segredo: é o endereço do backend, e a chave
 * da API vive lá dentro. Sem ela não há servidor, e cada porta di-lo à sua maneira.
 */

import type { Platform } from './types';
import { RemoteAccountPort, UnavailableAccountPort } from './web/account';
import { RemoteFoodDatabase, UnavailableFoodDatabase } from './web/foodDatabase';
import { RemoteLicencePort, UnmanagedLicencePort } from './web/licence';
import { RemoteAssistantPort, UnavailableAssistantPort } from './web/remoteAssistant';
import { RemotePostsPort, UnavailablePostsPort } from './web/posts';
import { RemoteTeamPort, UnavailableTeamPort } from './web/team';

export const serverUrl = (): string | null => import.meta.env.VITE_PACE_API_URL?.trim() || null;

type RemotePorts = Pick<Platform, 'account' | 'team' | 'posts' | 'assistant' | 'foodDatabase' | 'licence'>;

export function createRemotePorts(url = serverUrl()): RemotePorts {
  if (!url) {
    return {
      account: new UnavailableAccountPort(),
      team: new UnavailableTeamPort(),
      posts: new UnavailablePostsPort(),
      assistant: new UnavailableAssistantPort(),
      foodDatabase: new UnavailableFoodDatabase(),
      // Sem Worker não há loja nem licenças, e a aplicação abre para toda a gente.
      licence: new UnmanagedLicencePort(),
    };
  }
  return {
    account: new RemoteAccountPort(url),
    team: new RemoteTeamPort(url),
    posts: new RemotePostsPort(url),
    assistant: new RemoteAssistantPort(url),
    /*
     * O endpoint do Open Food Facts que sabe procurar texto livre não devolve
     * cabeçalhos de CORS, e da página não há maneira de lá chegar.
     */
    foodDatabase: new RemoteFoodDatabase(url),
    licence: new RemoteLicencePort(url),
  };
}

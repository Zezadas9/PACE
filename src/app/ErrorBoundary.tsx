/**
 * O que aparece quando um ecrã rebenta.
 *
 * Sem isto, um erro a desenhar um ecrã deixava a aplicação toda em branco, e
 * ninguém ficava a saber. Há um à volta de cada ecrã, para a barra de baixo
 * continuar a funcionar, e outro à volta de tudo.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { describeFailure } from '../services/report';
import { ProblemScreen } from './ProblemScreen';

interface Props {
  children: ReactNode;
  /** Mudar de ecrã é começar de novo. */
  resetKey?: string;
  /** Mostra a saída para o Hoje. */
  onHome?: () => void;
}

interface State {
  error: Error | null;
  failure: string;
  resetKey?: string;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, failure: '', resetKey: this.props.resetKey };

  private retried = false;

  static getDerivedStateFromError(cause: unknown): Partial<State> {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    return { error, failure: describeFailure(error) };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, failure: '', resetKey: props.resetKey };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({ failure: describeFailure(error, info.componentStack) });
  }

  override componentDidUpdate(before: Props): void {
    if (before.resetKey !== this.props.resetKey) this.retried = false;
  }

  /** Primeiro volta a desenhar. Se tornar a falhar, volta a abrir a aplicação. */
  private readonly retry = (): void => {
    if (this.retried) {
      window.location.reload();
      return;
    }
    this.retried = true;
    this.setState({ error: null, failure: '' });
  };

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return <ProblemScreen failure={this.state.failure} onRetry={this.retry} onHome={this.props.onHome} />;
  }
}

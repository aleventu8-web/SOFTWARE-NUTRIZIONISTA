// Rete di sicurezza: se una schermata va in errore mostra un messaggio con «Riprova» invece di una pagina bianca.
import React from 'react';

export default class Boundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="boundary">
        <h2>Qualcosa è andato storto</h2>
        <p>{String(this.state.err && this.state.err.message)}</p>
        <button type="button" className="btn primary" onClick={() => this.setState({ err: null })}>
          Riprova
        </button>
      </div>
    );
  }
}

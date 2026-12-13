import { useState } from 'react';
import { adminFailure } from '../api/admin-client';

export function confirmNavigation() {
  return (
    !document.querySelector('form[data-dirty="true"]') ||
    window.confirm('¿Descartar los cambios sin guardar?')
  );
}

export function useDraftGuard() {
  const [dirty, setDirty] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  function clear() {
    setDirty(false);
    setUncertain(false);
  }
  function replace() {
    if (dirty && !window.confirm('¿Descartar los cambios sin guardar?')) return false;
    clear();
    return true;
  }
  function failed(cause: unknown) {
    const { category } = adminFailure(cause);
    if (category === 'network' || category === 'server') setUncertain(true);
  }
  function canCreate() {
    return (
      !uncertain ||
      window.confirm(
        'El resultado del envío anterior no se ha confirmado. ¿Has comprobado en la lista que no se creó el registro y quieres enviarlo de nuevo?',
      )
    );
  }
  return {
    fields: { 'data-dirty': dirty, onChangeCapture: () => setDirty(true) },
    replace,
    clear,
    failed,
    canCreate,
  };
}

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type {
  ConfirmationOutcome,
  IncidentStatus,
  IncidentStatusHistoryItem,
} from '@unimovil/contracts';
import type { useAuth } from '../account/AuthProvider';
import { colors, radius, spacing, typography } from '../../shared/theme';
import { ActionButton, SurfaceCard } from '../../shared/ui';
import { INCIDENT_STATUS_LABELS, localDate } from './labels';

type SessionRequest = ReturnType<typeof useAuth>['request'];
type VisibleTransition = Pick<
  IncidentStatusHistoryItem,
  'id' | 'fromStatus' | 'toStatus' | 'createdAt' | 'informantResponse'
>;

interface OwnDetail {
  status: IncidentStatus;
  statusHistory: readonly VisibleTransition[];
}

export function OwnIncidentDetail({
  incidentId,
  request,
  onStatus,
}: {
  incidentId: string;
  request: SessionRequest;
  onStatus(id: string, status: IncidentStatus): void;
}) {
  const path = `/me/incidents/${encodeURIComponent(incidentId)}`;
  const [detail, setDetail] = useState<OwnDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await request(path);
        const { incident } = (await response.json()) as { incident: OwnDetail };
        if (active) {
          setDetail(incident);
          onStatus(incidentId, incident.status);
        }
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [path, request, attempt, incidentId, onStatus]);

  if (failed) {
    return (
      <SurfaceCard style={styles.detailCard} tone="surfaceAlt">
        <View
          accessible
          accessibilityLiveRegion="assertive"
          accessibilityRole="alert"
          style={styles.errorBanner}
        >
          <Text style={styles.errorText}>
            No se ha podido cargar el detalle de la incidencia.
          </Text>
        </View>
        <ActionButton
          compact
          label="Reintentar el detalle"
          onPress={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
          variant="outline"
        />
      </SurfaceCard>
    );
  }

  if (!detail) {
    return (
      <Text accessibilityLiveRegion="polite" style={styles.copy}>
        Cargando el detalle…
      </Text>
    );
  }

  return (
    <SurfaceCard style={styles.detailCard} tone="surfaceAlt">
      <Text style={styles.heading}>
        Estado actual: {INCIDENT_STATUS_LABELS[detail.status]}
      </Text>
      <Text accessibilityRole="header" style={styles.heading}>
        Historial de cambios
      </Text>
      {detail.statusHistory.length === 0 && (
        <Text style={styles.copy}>Todavía no hay cambios de estado.</Text>
      )}
      {detail.statusHistory.map((entry) => (
        <View key={entry.id} style={styles.historyEntry}>
          <Text style={styles.historyTransition}>
            {localDate(entry.createdAt)} · {INCIDENT_STATUS_LABELS[entry.fromStatus]} →{' '}
            {INCIDENT_STATUS_LABELS[entry.toStatus]}
          </Text>
          {entry.informantResponse ? (
            <Text style={styles.informantReply}>
              Respuesta para ti: {entry.informantResponse}
            </Text>
          ) : null}
        </View>
      ))}
      <ConfirmationForm path={path} status={detail.status} request={request} />
    </SurfaceCard>
  );
}

export function ConfirmationForm({
  path,
  status,
  request,
}: {
  path: string;
  status: IncidentStatus;
  request: SessionRequest;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function confirm(outcome: ConfirmationOutcome) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFailed(false);
    setMessage('');
    try {
      await request(`${path}/confirmations`, {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      });
      setMessage(
        outcome === 'still_active'
          ? 'Has indicado que el problema sigue activo.'
          : 'Has indicado que el problema está solucionado.',
      );
    } catch {
      setFailed(true);
      setMessage(
        'No se ha podido guardar tu confirmación. Vuelve a elegir una opción para reintentar.',
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (status === 'closed') {
    return (
      <Text style={styles.copy}>
        Esta incidencia está cerrada y ya no admite confirmaciones.
      </Text>
    );
  }

  return (
    <View style={styles.group}>
      <Text style={styles.heading}>¿Sigue presente el problema?</Text>
      <Text style={styles.copy}>
        Tu respuesta es privada y caduca a los 30 días de su última actualización. No
        cambia automáticamente el estado oficial.
      </Text>
      <View style={styles.row}>
        <ActionButton
          compact
          disabled={busy}
          label="Sigue activo"
          onPress={() => void confirm('still_active')}
          variant="outline"
        />
        <ActionButton
          compact
          disabled={busy}
          label="Está solucionado"
          onPress={() => void confirm('resolved')}
          variant="tonal"
        />
      </View>
      {busy ? (
        <Text accessibilityLiveRegion="polite" style={styles.copy}>
          Guardando tu confirmación…
        </Text>
      ) : message ? (
        <View
          accessible
          accessibilityLiveRegion={failed ? 'assertive' : 'polite'}
          accessibilityRole={failed ? 'alert' : undefined}
          style={failed ? styles.errorBanner : styles.successBanner}
        >
          <Text style={failed ? styles.errorText : styles.successText}>{message}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  detailCard: {
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  group: {
    gap: spacing.sm,
  },
  heading: {
    ...typography.secondary,
    color: colors.ink,
    fontWeight: '700',
  },
  copy: {
    ...typography.caption,
    color: colors.muted,
  },
  historyEntry: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  historyTransition: {
    ...typography.caption,
    color: colors.ink,
    fontWeight: '600',
  },
  informantReply: {
    ...typography.caption,
    color: colors.muted,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  errorBanner: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.dangerText,
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerText,
    fontWeight: '600',
  },
  successBanner: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.successSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.successText,
  },
  successText: {
    ...typography.caption,
    color: colors.successText,
    fontWeight: '600',
  },
});

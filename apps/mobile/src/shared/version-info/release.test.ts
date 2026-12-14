import appConfig from '../../../app.json';
import {
  buildTechnicalDiagnosticSummary,
  getArtifactReleaseMetadata,
  getBundledReleaseNotes,
  getFaqEntries,
  resolveApprovedSupportChannel,
  sanitizeTechnicalReportText,
} from './index';

describe('Artifact release metadata, FAQ and release notes (HU-096, HU-098)', () => {
  it('derives installed version from app.json metadata and marks build as development candidate by default', () => {
    const metadata = getArtifactReleaseMetadata();
    expect(metadata.appName).toBe(appConfig.expo.name);
    expect(metadata.version).toBe(appConfig.expo.version);
    expect(metadata.releaseStage).toBe('development_candidate');
    expect(metadata.supportChannel).toBeNull();
  });

  it('rejects unapproved, incomplete, personal email or GitHub support channels', () => {
    expect(resolveApprovedSupportChannel(null)).toBeNull();
    expect(
      resolveApprovedSupportChannel({
        approved: false,
        label: 'Mesa campus',
        responsibleTeam: 'Movilidad UCM',
        contactUri: 'https://soporte.ucm.example/movilidad',
      }),
    ).toBeNull();
    expect(
      resolveApprovedSupportChannel({
        approved: true,
        label: 'GitHub Issues',
        responsibleTeam: 'Equipo',
        contactUri: 'https://github.com/ddavid07/UniMovil/issues',
      }),
    ).toBeNull();
    expect(
      resolveApprovedSupportChannel({
        approved: true,
        label: 'Correo personal',
        responsibleTeam: 'Persona individual',
        contactUri: 'mailto:alguien@gmail.com',
      }),
    ).toBeNull();
    expect(
      resolveApprovedSupportChannel({
        approved: true,
        label: 'Canal HTTP inseguro',
        responsibleTeam: 'Movilidad UCM',
        contactUri: 'http://soporte.ucm.example/movilidad',
      }),
    ).toBeNull();

    const valid = resolveApprovedSupportChannel({
      approved: true,
      label: 'CAU Movilidad Campus',
      responsibleTeam: 'Servicio de Movilidad UCM',
      contactUri: 'https://soporte.ucm.example/unimovil',
    });
    expect(valid).toEqual({
      label: 'CAU Movilidad Campus',
      responsibleTeam: 'Servicio de Movilidad UCM',
      contactUri: 'https://soporte.ucm.example/unimovil',
      allowsTechnicalReport: true,
    });
  });

  it('redacts tokens, credentials, passwords and email addresses in technical report text', () => {
    const rawNote =
      'Fallo al abrir ruta con Bearer secret-jwt-value, token=abc123xyz, password: SuperSecret123!, eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U y correo estudiante@ucm.es';
    const sanitized = sanitizeTechnicalReportText(rawNote);
    expect(sanitized).not.toContain('secret-jwt-value');
    expect(sanitized).not.toContain('abc123xyz');
    expect(sanitized).not.toContain('SuperSecret123!');
    expect(sanitized).not.toContain('eyJhbGci');
    expect(sanitized).not.toContain('estudiante@ucm.es');

    const summary = buildTechnicalDiagnosticSummary({
      platform: 'Android',
      note: rawNote,
    });
    expect(summary).toContain(`UniMovil ${appConfig.expo.version}`);
    expect(summary).toContain('Android');
    expect(summary).not.toContain('SuperSecret123!');
    expect(summary).not.toContain('estudiante@ucm.es');
  });

  it('provides Spanish and English FAQ entries with identical IDs and mandatory scope disclosures', () => {
    const esFaq = getFaqEntries('es');
    const enFaq = getFaqEntries('en');
    expect(esFaq.map((item) => item.id)).toEqual([
      'map-and-offline',
      'routes-and-transit',
      'accessibility-certainty',
      'incidents-and-privacy',
      'permissions-and-notifications',
    ]);
    expect(enFaq.map((item) => item.id)).toEqual(esFaq.map((item) => item.id));

    const esCombined = esFaq
      .map((item) => `${item.question} ${item.answer} ${item.keyLimit}`)
      .join(' ');
    expect(esCombined).toContain('El mapa base no funciona offline');
    expect(esCombined).toContain('Las llegadas de autobús no son en tiempo real');
    expect(esCombined).toContain(
      'No se certifican rutas accesibles sin datos confirmados',
    );
    expect(esCombined).toContain(
      'Las notificaciones no se entregan remotamente ni en segundo plano',
    );
  });

  it('bundles release notes linked to artifact version without claiming published store status', () => {
    const metadata = getArtifactReleaseMetadata();
    const esNotes = getBundledReleaseNotes('es', metadata);
    const enNotes = getBundledReleaseNotes('en', metadata);

    expect(esNotes).toHaveLength(1);
    expect(enNotes).toHaveLength(1);
    expect(esNotes[0]?.version).toBe(metadata.version);
    expect(enNotes[0]?.version).toBe(metadata.version);
    expect(esNotes[0]?.stage).toBe('development_candidate');
    expect(esNotes[0]?.dataPreservationNote).toMatch(
      /favoritos.*preferencias.*incidencias/i,
    );
    expect(enNotes[0]?.dataPreservationNote).toMatch(
      /favorites.*preferences.*incidents/i,
    );
  });
});

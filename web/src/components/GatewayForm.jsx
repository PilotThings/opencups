import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { VStack, HStack } from '@astryxdesign/core/Layout';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Link } from '@astryxdesign/core/Link';
import { Divider } from '@astryxdesign/core/Divider';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { api } from '../api.js';
import { Selector } from '@astryxdesign/core/Selector';
import { PemField } from './common.jsx';
import { dateTime } from '../format.js';

const empty = {
  eui: '', name: '', description: '', tcUri: '', cupsUri: '',
  tcAuth: 'certificate', tcTrustPem: '', tcCertPem: '', tcKeyPem: '', tcToken: '',
  cupsMode: 'generate', cupsCertPem: '', cupsKeyPem: '',
};

/**
 * Create (gateway == null) or edit a gateway.
 * In edit mode, credential fields left empty keep their current value.
 */
export function GatewayForm({ isOpen, onOpenChange, gateway, onSaved }) {
  const isEdit = Boolean(gateway);
  const [f, setF] = useState(empty);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  // null while checking setup; otherwise configuration and gateway list status.
  const [cs, setCs] = useState(null);
  const [source, setSource] = useState('manual');
  const [selectedGateway, setSelectedGateway] = useState('');
  const [lnsMode, setLnsMode] = useState('setup');
  const [setupLnsUrl, setSetupLnsUrl] = useState('');
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSource('manual');
    setSelectedGateway('');
    setLnsMode(gateway && (gateway.tcUri || gateway.tcTrust) ? 'override' : 'setup');
    setSetupLnsUrl('');
    setF(gateway ? {
      ...empty,
      eui: gateway.euiFormatted,
      name: gateway.name,
      description: gateway.description,
      tcUri: gateway.tcUri || '',
      cupsUri: gateway.cupsUri || '',
      tcAuth: gateway.tcAuth === 'none' ? 'none' : gateway.tcAuth,
      cupsMode: 'keep',
    } : empty);
  }, [isOpen, gateway]);

  useEffect(() => {
    setCs(null);
    if (!isOpen) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const setup = await api('/setup');
        if (cancelled) return;
        setSetupLnsUrl(setup.lnsUrl || '');
        if (!setup.chirpstack) {
          setCs({ configured: false, gateways: [], error: null });
          return;
        }
        if (gateway) {
          setCs({ configured: true, gateways: [], error: null });
          return;
        }
        setCs({ configured: true, gateways: null, error: null });
        const gateways = await api('/chirpstack/gateways');
        if (!cancelled) setCs({ configured: true, gateways, error: null });
      } catch (e) {
        if (!cancelled) setCs((c) => ({ configured: c?.configured || false, gateways: [], error: e.message }));
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, gateway]);

  const pickChirpStack = (eui) => {
    const g = cs?.gateways?.find((x) => x.eui === eui);
    setSelectedGateway(eui);
    setF((s) => (g ? { ...s, eui: g.eui, name: g.name || '', description: g.description || '', tcAuth: 'chirpstack' } : { ...s, eui: '' }));
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    const body = { name: f.name, description: f.description, tcUri: lnsMode === 'override' ? f.tcUri : '', cupsUri: f.cupsUri };
    if (!isEdit) body.eui = f.eui;
    if (lnsMode === 'setup') body.tcTrustPem = '';
    else if (f.tcTrustPem.trim()) body.tcTrustPem = f.tcTrustPem;
    if (f.tcAuth === 'chirpstack') {
      body.generateChirpStackCert = true;
    } else if (f.tcAuth === 'certificate') {
      if (f.tcCertPem.trim() || f.tcKeyPem.trim()) Object.assign(body, { tcCertPem: f.tcCertPem, tcKeyPem: f.tcKeyPem });
      if (isEdit && gateway.tcAuth === 'token') body.tcToken = '';
    } else if (f.tcAuth === 'token') {
      if (f.tcToken.trim()) body.tcToken = f.tcToken;
      if (isEdit && gateway.tcAuth === 'certificate') Object.assign(body, { tcCertPem: '', tcKeyPem: '' });
    } else {
      Object.assign(body, { tcCertPem: '', tcKeyPem: '', tcToken: '' });
    }
    if (f.cupsMode === 'provide') Object.assign(body, { cupsCertPem: f.cupsCertPem, cupsKeyPem: f.cupsKeyPem });
    if (!isEdit && f.cupsMode === 'none') body.generateCupsCert = false;
    try {
      const saved = isEdit
        ? await api(`/gateways/${gateway.eui}`, { method: 'PATCH', body })
        : await api('/gateways', { method: 'POST', body });
      onSaved(saved);
      onOpenChange(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const keepHint = isEdit ? 'Leave empty to keep the current value.' : undefined;
  const chirpStackSelected = !isEdit && source === 'chirpstack' && Boolean(selectedGateway);
  const chirpStackUnavailable = !isEdit && source === 'chirpstack' && Boolean(cs?.error);

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} purpose="form" width={640} maxHeight="90dvh" style={!isEdit ? { height: '90dvh' } : undefined}>
      <DialogHeader title={isEdit ? `Edit ${gateway.name || gateway.euiFormatted}` : 'Add gateway'} onOpenChange={onOpenChange} />
      <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
      <VStack gap={5} padding={5} style={{ minHeight: '100%', boxSizing: 'border-box' }}>
        {error && <Banner status="error" title="Could not save gateway" description={error} />}

        <VStack gap={3}>
          {!isEdit && (
            <VStack gap={2}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <Text type="label">Gateway source</Text>
                <SegmentedControl aria-label="Gateway source" value={source} onChange={(value) => {
                  setSource(value);
                  setSelectedGateway('');
                  if (value === 'manual') setF((s) => ({ ...s, tcAuth: s.tcAuth === 'chirpstack' ? 'certificate' : s.tcAuth }));
                }}>
                  <SegmentedControlItem value="manual" label="Manual" />
                  <SegmentedControlItem value="chirpstack" label="From ChirpStack" isDisabled={!cs?.configured} />
                </SegmentedControl>
              </div>
              {!cs && <Text type="supporting">Checking ChirpStack integration…</Text>}
              {cs && !cs.configured && !cs.error && <Text type="supporting">Configure the ChirpStack integration in Setup to select a gateway from ChirpStack.</Text>}
              {source === 'chirpstack' && cs?.error && <Banner status="warning" title={cs.configured ? 'Could not load ChirpStack gateways' : 'Could not check ChirpStack integration'} description={cs.error} />}
              {(chirpStackUnavailable || (cs && !cs.configured)) && <Link href="/setup#setup-chirpstack">Go to ChirpStack settings</Link>}
              {source === 'chirpstack' && !chirpStackUnavailable && <Selector label="ChirpStack gateway" value={selectedGateway} onChange={pickChirpStack}
                isDisabled={!cs.gateways?.length}
                description={cs.gateways === null ? 'Loading…' : cs.gateways.length
                  ? 'Select a gateway to fill in its read-only EUI, name, and description.'
                  : cs.error ? 'Choose Manual to enter a gateway instead.' : 'All ChirpStack gateways of this tenant are already in OpenCUPS.'}
                options={[{ value: '', label: 'Select a gateway' }, ...(cs.gateways || []).map((g) => ({
                  value: g.eui, label: `${g.name || g.gatewayId} · ${g.gatewayId}${g.lastSeenAt ? ` · seen ${dateTime(g.lastSeenAt)}` : ''}`,
                }))]} />}
            </VStack>
          )}
          {!chirpStackUnavailable && <>
          <TextInput label="Gateway EUI" value={f.eui} onChange={set('eui')} isDisabled={isEdit} isReadOnly={chirpStackSelected}
            description="EUI-64 (B8-27-EB-FF-FE-61-51-B5) or Station id6 (b827:ebff:fe61:51b5)" placeholder="B8-27-EB-FF-FE-61-51-B5" />
          <TextInput label="Name" value={f.name} onChange={set('name')} placeholder="Rooftop gateway" isReadOnly={chirpStackSelected} />
          <TextInput label="Description" value={f.description} onChange={set('description')} isOptional isReadOnly={chirpStackSelected} />
          </>}
        </VStack>

        {!chirpStackUnavailable && <>
        <Divider />
        <VStack gap={3}>
          <Heading level={4}>LNS connection</Heading>
          <VStack gap={2}>
            <Text type="label">LNS settings</Text>
            <SegmentedControl aria-label="LNS settings" value={lnsMode} onChange={setLnsMode}>
              <SegmentedControlItem value="setup" label={setupLnsUrl ? `Use ${setupLnsUrl}` : 'Use Setup settings'} />
              <SegmentedControlItem value="override" label="Override" />
            </SegmentedControl>
            {!setupLnsUrl && lnsMode === 'setup' && <Text type="supporting">No LNS URL is configured in Setup.</Text>}
          </VStack>
          {lnsMode === 'override' && <>
            <TextInput label="LNS URI override" value={f.tcUri} onChange={set('tcUri')} isOptional
              description="Leave empty to use the LNS URL from Setup." placeholder="wss://lns.example.com:8887" />
            <PemField label="LNS trust (CA certificate)" value={f.tcTrustPem} onChange={set('tcTrustPem')} isOptional uploadOnly
              description={keepHint || 'Leave empty to use the default LNS trust from Setup.'} />
          </>}
          <VStack gap={2}>
            <Text type="label">LNS client authentication</Text>
            <SegmentedControl value={f.tcAuth} onChange={set('tcAuth')}>
              <SegmentedControlItem value="certificate" label="Client certificate" />
              {(isEdit || source === 'chirpstack') && <SegmentedControlItem value="chirpstack" label="From ChirpStack" isDisabled={!cs?.configured} />}
              <SegmentedControlItem value="token" label="Auth token" />
              <SegmentedControlItem value="none" label="None" />
            </SegmentedControl>
          </VStack>
          {f.tcAuth === 'chirpstack' && <Text type="supporting">ChirpStack will generate a client certificate and private key when you save. The gateway must exist in the configured tenant, and ChirpStack must have a gateway CA configured.</Text>}
          {f.tcAuth === 'certificate' && (
            <>
              <PemField label="LNS client certificate" value={f.tcCertPem} onChange={set('tcCertPem')} description={keepHint} uploadOnly />
              <PemField label="LNS client private key" value={f.tcKeyPem} onChange={set('tcKeyPem')} description={keepHint} uploadOnly />
            </>
          )}
          {f.tcAuth === 'token' && (
            <TextInput label="Auth header" type="password" value={f.tcToken} onChange={set('tcToken')}
              description={keepHint || 'Full HTTP header line sent to the LNS, e.g. "Authorization: Bearer NNSXS…"'} />
          )}
        </VStack>

        <Divider />
        <VStack gap={3}>
          <Heading level={4}>CUPS client certificate</Heading>
          <SegmentedControl value={f.cupsMode} onChange={set('cupsMode')}>
            {isEdit && <SegmentedControlItem value="keep" label="Keep current" />}
            {!isEdit && <SegmentedControlItem value="generate" label="Generate from CA" />}
            <SegmentedControlItem value="provide" label="Provide certificate" />
            {!isEdit && <SegmentedControlItem value="none" label="None" />}
          </SegmentedControl>
          {f.cupsMode === 'generate' && <Text type="supporting">A client certificate with CN = gateway EUI is issued by the CUPS CA.</Text>}
          {f.cupsMode === 'none' && <Text type="supporting">Only works when Setup does not require client certificates.</Text>}
          {f.cupsMode === 'provide' && (
            <>
              <PemField label="CUPS client certificate" value={f.cupsCertPem} onChange={set('cupsCertPem')} description="Must be signed by the CUPS CA." />
              <PemField label="CUPS client private key" value={f.cupsKeyPem} onChange={set('cupsKeyPem')} placeholder="-----BEGIN EC PRIVATE KEY-----" />
            </>
          )}
        </VStack>
        </>}

        <HStack hAlign="end" gap={2} style={{ marginTop: 'auto' }}>
          <Button label="Cancel" variant="ghost" onClick={() => onOpenChange(false)} />
          {!chirpStackUnavailable && <Button label={isEdit ? 'Save changes' : 'Add gateway'} variant="primary" onClick={submit} isLoading={saving}
            isDisabled={saving || (!isEdit && (!f.eui.trim() || (source === 'chirpstack' && !selectedGateway)))} />}
        </HStack>
      </VStack>
      </div>
    </Dialog>
  );
}

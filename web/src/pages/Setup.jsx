import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { VStack, HStack } from '@astryxdesign/core/Layout';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Card } from '@astryxdesign/core/Card';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { TextInput } from '@astryxdesign/core/TextInput';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { FileInput } from '@astryxdesign/core/FileInput';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Link } from '@astryxdesign/core/Link';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { Selector } from '@astryxdesign/core/Selector';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { useToast } from '@astryxdesign/core/Toast';
import { useApi } from '../hooks.js';
import { api, downloadText } from '../api.js';
import { CertDetails, ErrorBanner, Loading, Page, PemField } from '../components/common.jsx';

const SCROLL_MARGIN = { scrollMarginTop: 24 };

function CaSection({ setup, onChanged }) {
  const toast = useToast();
  const [mode, setMode] = useState('self-signed');
  const [caTab, setCaTab] = useState('x509');
  const [cn, setCn] = useState('OpenCUPS Root CA');
  const [org, setOrg] = useState('OpenCUPS');
  const [days, setDays] = useState('3650');
  const [keyType, setKeyType] = useState('ec-p256');
  const [caSanHosts, setCaSanHosts] = useState('');
  const [certPem, setCertPem] = useState('');
  const [keyPem, setKeyPem] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = mode === 'upload'
        ? await api('/setup/ca/upload', { method: 'POST', body: { certPem, keyPem } })
        : await api('/setup/ca/self-signed', { method: 'POST', body: { commonName: cn, organization: org, validityDays: Number(days), keyType, caSanHosts: caSanHosts.split(',').map((host) => host.trim()).filter(Boolean) } });
      onChanged(next);
      setCertPem('');
      setKeyPem('');
      if (mode === 'self-signed' && caSanHosts.trim() && !next.ca?.subjectAltName) {
        setError('The CA was replaced, but its certificate has no SAN. The server may need to be restarted to load the latest code.');
        return;
      }
      toast({ body: 'CUPS CA updated and server certificate re-issued' });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  const submit = () => (setup.ca ? setConfirm(true) : apply());

  return (
    <Card>
      <VStack gap={5}>
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Heading level={2}>CUPS CA certificate</Heading>
            {setup.ca && <Badge variant="neutral" label={setup.ca.source === 'uploaded' ? 'Uploaded' : 'Self-signed'} />}
          </HStack>
          {setup.ca && (
            <Button label="Download" size="sm" onClick={() => downloadText('cups.trust', setup.ca.certPem)} />
          )}
        </HStack>

        {setup.ca ? (
          <VStack gap={4}>
            <TabList value={caTab} onChange={setCaTab} role="tablist" aria-label="CA certificate view">
              <Tab value="x509" label="X509" /><Tab value="raw" label="Raw" />
            </TabList>
            {caTab === 'x509' ? <CertDetails cert={setup.ca} showMissingSan /> : <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '50vh', overflow: 'auto', margin: 0 }}>{setup.ca.certPem}</pre>}
          </VStack>
        ) : <Banner status="warning" title="No CA configured" description="The CUPS endpoint is stopped until a CA is configured." />}

        <Divider />
        <VStack gap={4}>
          <Heading level={3}>{setup.ca ? 'Replace CA' : 'Configure CA'}</Heading>
          {error && <Banner status="error" title="CA certificate" description={error} />}
          <SegmentedControl value={mode} onChange={setMode}>
            <SegmentedControlItem value="self-signed" label="Generate self-signed" />
            <SegmentedControlItem value="upload" label="Upload certificate + key" />
          </SegmentedControl>
          {mode === 'self-signed' ? (
            <VStack gap={3}>
              <TextInput label="Common name (CN)" value={cn} onChange={setCn} />
              <TextInput label="Organization" value={org} onChange={setOrg} isOptional />
              <TextInput label="CA certificate SANs" value={caSanHosts} onChange={setCaSanHosts}
                description="Enter comma-separated IP addresses or DNS names to include in the new CA certificate." placeholder="192.168.2.22, ca.example.com" />
              <HStack gap={3} wrap="wrap">
                <TextInput label="Validity (days)" value={days} onChange={setDays} inputMode="numeric" width={180} />
                <Selector label="Key type" value={keyType} onChange={setKeyType} width={220}
                  options={[{ value: 'ec-p256', label: 'ECDSA P-256' }, { value: 'rsa-2048', label: 'RSA 2048' }]} />
              </HStack>
            </VStack>
          ) : (
            <VStack gap={3}>
              <PemField label="CA certificate" value={certPem} onChange={setCertPem} description="Must be a CA certificate (basicConstraints CA:TRUE)." placeholder="-----BEGIN CERTIFICATE-----" />
              <PemField label="CA private key" value={keyPem} onChange={setKeyPem} description="Stored in the database; used to issue server and gateway certificates." placeholder="-----BEGIN EC PRIVATE KEY-----" />
            </VStack>
          )}
          <HStack>
            <Button label={mode === 'upload' ? 'Upload CA' : 'Generate CA certificate + key'} variant="primary" onClick={submit} isLoading={busy}
              isDisabled={busy || (mode === 'upload' ? (!certPem.trim() || !keyPem.trim()) : !caSanHosts.split(',').some((host) => host.trim()))} />
          </HStack>
        </VStack>
      </VStack>
      <AlertDialog isOpen={confirm} onOpenChange={setConfirm} title="Replace the CUPS CA?"
        description="The CUPS server certificate is re-issued from the new CA. Gateways that only trust the current CA can no longer connect and must be re-bootstrapped with new cups.trust/cups.crt/cups.key files (renew their CUPS certificate first)."
        actionLabel="Replace CA" onAction={apply} isActionLoading={busy} />
    </Card>
  );
}

function ServerCertificate({ setup }) {
  return (
    <VStack gap={3}>
      <Heading level={3}>CUPS server certificate</Heading>
      <Text type="supporting">Certificate presented to gateways by the CUPS server. Its DNS and IP SANs match the CA certificate.</Text>
      {setup.serverCert && <CertDetails cert={setup.serverCert} showMissingSan />}
    </VStack>
  );
}

function GeneralSection({ setup, onChanged }) {
  const toast = useToast();
  const [cupsUrl, setCupsUrl] = useState(setup.cupsPublicUrl);
  const [lnsUrl, setLnsUrl] = useState(setup.lnsUrl);
  const [lnsTrust, setLnsTrust] = useState(setup.lnsTrustPem);
  const [trustInfo, setTrustInfo] = useState(setup.lnsTrust);
  const [trustFile, setTrustFile] = useState(null);
  const [trustError, setTrustError] = useState(null);
  const [trustLoading, setTrustLoading] = useState(false);
  const [trustOpen, setTrustOpen] = useState(false);
  const [trustTab, setTrustTab] = useState('x509');
  const [requireCert, setRequireCert] = useState(setup.requireClientCert);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCupsUrl(setup.cupsPublicUrl);
    setLnsUrl(setup.lnsUrl);
    setLnsTrust(setup.lnsTrustPem);
    setTrustInfo(setup.lnsTrust);
    setTrustFile(null);
    setTrustError(null);
    setRequireCert(setup.requireClientCert);
  }, [setup.cupsPublicUrl, setup.lnsUrl, setup.lnsTrustPem, setup.requireClientCert]);

  const pickTrust = async (file) => {
    if (!file) return;
    setTrustError(null);
    setTrustLoading(true);
    try {
      const pem = await file.text();
      const info = await api('/setup/certificate-info', { method: 'POST', body: { certPem: pem } });
      setLnsTrust(pem);
      setTrustInfo(info);
      setTrustFile(file);
    } catch (e) {
      setTrustError(e.message || 'Could not read certificate');
    } finally {
      setTrustLoading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await api('/setup', { method: 'PUT', body: { cupsPublicUrl: cupsUrl, lnsUrl, lnsTrustPem: lnsTrust, requireClientCert: requireCert } }));
      toast({ body: 'Settings saved' });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <VStack gap={5}>
        <VStack gap={1}>
          <Heading level={2}>CUPS endpoints</Heading>
          <Text type="supporting">refer your gateway manufacturer how to use theses endoints</Text>
        </VStack>
        {error && <Banner status="error" title="Settings not saved" description={error} />}
        <TextInput label="CUPS public URL" value={cupsUrl} onChange={setCupsUrl} type="url"
          description="URL gateways use to reach this CUPS server (cups.uri). Its host must match a SAN on the CA certificate." placeholder="https://cups.example.com:6040" />
        <ServerCertificate setup={setup} />
        <Divider />
        <TextInput label="LNS URL" value={lnsUrl} onChange={setLnsUrl} type="url"
          description={setup.chirpstack
            ? 'Enter the gateway-accessible Basics Station URL of your ChirpStack Gateway Bridge (ws:// or wss://). It may differ from the ChirpStack API server and cannot be discovered through that API.'
            : 'LNS (tc.uri) handed to every gateway, e.g. wss://eu1.cloud.thethings.network:8887'} placeholder="wss://lns.example.com:8887" />
        <VStack gap={2}>
          <Text type="label">Default LNS trust · Optional</Text>
          <Text type="supporting">CA certificate of the LNS (tc.trust) used for gateways without their own trust.</Text>
          {lnsTrust && trustInfo ? (
            <HStack gap={3} vAlign="center" wrap="wrap">
              <Link onClick={() => { setTrustTab('x509'); setTrustOpen(true); }}>{trustFile?.name || 'View certificate'}</Link>
              <Button label="Remove" size="sm" variant="ghost" onClick={() => { setLnsTrust(''); setTrustInfo(null); setTrustFile(null); }} />
            </HStack>
          ) : (
            <FileInput label="Upload default LNS trust certificate" value={null} onChange={pickTrust} accept=".pem,.crt,.cer,.trust,.txt" placeholder="Choose a certificate file" />
          )}
          {trustError && <Banner status="error" title="Certificate not selected" description={trustError} />}
        </VStack>
        <CheckboxInput label="Require gateway client certificate" value={requireCert} onChange={setRequireCert}
          description="Gateways must authenticate with a CUPS client certificate signed by the CUPS CA. Turning this off identifies gateways by EUI only." />
        <HStack>
          <Button label="Save settings" variant="primary" onClick={save} isLoading={busy} isDisabled={busy || trustLoading} />
        </HStack>
      </VStack>
      <Dialog isOpen={trustOpen} onOpenChange={setTrustOpen} width={640} maxHeight="90dvh">
        <DialogHeader title="Default LNS trust" onOpenChange={setTrustOpen} />
        <VStack gap={4} padding={5}>
          <TabList value={trustTab} onChange={setTrustTab} role="tablist" aria-label="Certificate view">
            <Tab value="x509" label="X509" /><Tab value="raw" label="Raw" />
          </TabList>
          {trustTab === 'x509' ? <CertDetails cert={trustInfo} /> : <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '50vh', overflow: 'auto', margin: 0 }}>{lnsTrust}</pre>}
          <HStack gap={2} hAlign="end">
            <Button label="Copy" size="sm" onClick={() => navigator.clipboard.writeText(lnsTrust)} />
            <Button label="Download" size="sm" onClick={() => downloadText('tc.trust', lnsTrust)} />
          </HStack>
        </VStack>
      </Dialog>
    </Card>
  );
}

function ChirpStackSection({ setup, onChanged }) {
  const toast = useToast();
  const cs = setup.chirpstack;
  const [server, setServer] = useState(cs?.server || '');
  const [tls, setTls] = useState(cs?.tls ?? true);
  const [tenantId, setTenantId] = useState(cs?.tenantId || '');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState(null);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    setServer(cs?.server || '');
    setTls(cs?.tls ?? true);
    setTenantId(cs?.tenantId || '');
  }, [cs]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await api('/setup/chirpstack', { method: 'PUT', body: { server, tls, tenantId, apiKey } }));
      setConnectionFailed(false);
      setApiKey('');
      toast({ body: 'ChirpStack connected' });
    } catch (e) {
      setConnectionFailed(true);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      onChanged(await api('/setup/chirpstack', { method: 'DELETE' }));
      setConnectionFailed(false);
      setApiKey('');
      toast({ body: 'ChirpStack integration removed' });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  return (
    <Card>
      <VStack gap={5}>
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
          <VStack gap={1}>
            <Heading level={2}>ChirpStack integration</Heading>
            <Text type="supporting">Connects to the ChirpStack v4 gRPC API. When set, gateways can be picked from the tenant's ChirpStack gateway list when adding them.</Text>
          </VStack>
          {(cs || connectionFailed) && <Badge variant="neutral" label={connectionFailed ? 'Not connected' : 'Connected'} />}
        </HStack>
        {error && <Banner status="error" title="ChirpStack not saved" description={error} />}
        <TextInput label="API server" value={server} onChange={setServer} placeholder="chirpstack.example.com:8080"
          description="host:port of the ChirpStack gRPC API (the same port as the web UI, 8080 by default)." />
        <CheckboxInput label="Use TLS" value={tls} onChange={setTls} description="Turn off only when the API is served without TLS." />
        <TextInput label="Tenant ID" value={tenantId} onChange={setTenantId} placeholder="00000000-0000-0000-0000-000000000000"
          description="UUID of the tenant whose gateways are offered." />
        <TextInput label="API key" type="password" value={apiKey} onChange={setApiKey} isOptional={Boolean(cs)}
          description={cs ? 'Stored on the server and never shown again. Leave empty to keep the current key.' : 'Created in ChirpStack under API keys. A tenant API key is enough; it is stored on the server.'} />
        <HStack gap={2}>
          <Button label={cs ? 'Update connection' : 'Connect'} variant="primary" onClick={save} isLoading={busy}
            isDisabled={busy || !server.trim() || !tenantId.trim() || (!cs && !apiKey.trim())} />
          {cs && <Button label="Remove" variant="ghost" onClick={() => setConfirm(true)} isDisabled={busy} />}
        </HStack>
        <Text type="supporting">The connection is tested when saving.</Text>
      </VStack>
      <AlertDialog isOpen={confirm} onOpenChange={setConfirm} title="Remove the ChirpStack integration?"
        description="The stored API key is deleted. Existing gateways are not affected."
        actionLabel="Remove" onAction={remove} isActionLoading={busy} />
    </Card>
  );
}

export default function Setup() {
  const { data, error, setData } = useApi('/setup');
  const { hash } = useLocation();
  const loaded = Boolean(data);
  useEffect(() => {
    if (loaded && hash === '#setup-chirpstack') {
      document.getElementById('setup-chirpstack')?.scrollIntoView({ block: 'start' });
    }
  }, [loaded, hash]);
  return (
    <Page title="Setup" maxWidth={1160}>
      <ErrorBanner error={error} />
      {!data ? <Loading /> : (
        <div>
            <VStack gap={6}>
              <div id="setup-ca" style={SCROLL_MARGIN}><CaSection setup={data} onChanged={setData} /></div>
              <div id="setup-endpoints" style={SCROLL_MARGIN}><GeneralSection setup={data} onChanged={setData} /></div>
              <div id="setup-chirpstack" style={SCROLL_MARGIN}><ChirpStackSection setup={data} onChanged={setData} /></div>
              {/* lets the last section scroll up to the top of the screen */}
              <div aria-hidden style={{ height: '70vh' }} />
            </VStack>
        </div>
      )}
    </Page>
  );
}

import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { VStack, HStack } from '@astryxdesign/core/Layout';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Card } from '@astryxdesign/core/Card';
import { Grid } from '@astryxdesign/core/Grid';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { InfoTip } from '@astryxdesign/core/InfoTip';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { Link } from '@astryxdesign/core/Link';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Breadcrumbs, BreadcrumbItem } from '@astryxdesign/core/Breadcrumbs';
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList';
import { Table, pixel, proportional } from '@astryxdesign/core/Table';
import { useToast } from '@astryxdesign/core/Toast';
import { ArrowDownTrayIcon, ArrowPathIcon, ClipboardDocumentIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useApi } from '../hooks.js';
import { api, downloadBlob, downloadText, makeZip } from '../api.js';
import { CertDetails, ErrorBanner, Loading, Mono, Page } from '../components/common.jsx';
import { GatewayForm } from '../components/GatewayForm.jsx';
import { dateTime, expiryBadge, hex32, relativeTime } from '../format.js';

const requestColumns = [
  { key: 'ts', header: 'Time', width: pixel(190), renderCell: (r) => dateTime(r.ts) },
  { key: 'valid', header: 'Result', width: pixel(110), renderCell: (r) => <Badge variant={r.valid ? 'success' : 'error'} label={`${r.statusCode || 'TLS'} ${r.valid ? 'OK' : 'Rejected'}`} /> },
  {
    key: 'reason', header: 'Details', width: proportional(1),
    renderCell: (r) => (
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Text>{r.reason || '—'}</Text>
        {r.credSet && r.credSet !== 'regular' && <Badge variant="warning" label={`${r.credSet} cert`} />}
      </HStack>
    ),
  },
  { key: 'package', header: 'Station', width: pixel(110), renderCell: (r) => r.request?.package || '—' },
  { key: 'remoteAddr', header: 'From', width: pixel(160), renderCell: (r) => <Mono>{r.remoteAddr}</Mono> },
];

function CredentialFile({ eui, filename, label, available, cert, isKey, info, endpoint = 'bootstrap' }) {
  const [value, setValue] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [isOpen, setOpen] = useState(false);
  const [tab, setTab] = useState('x509');
  const toast = useToast();
  const run = async (action) => {
    try {
      const files = await api(`/gateways/${eui}/${endpoint}`);
      const content = files[filename];
      if (typeof content !== 'string') throw new Error(`${label} is not available`);
      if (action === 'show') setValue(content);
      if (action === 'download') downloadText(filename, content);
      if (action === 'copy') {
        await navigator.clipboard.writeText(content);
        toast({ body: `${label} copied to clipboard` });
      }
    } catch (e) {
      if (action === 'show') setLoadError(e.message || 'Unable to load credential');
      toast({ body: e.message || `Unable to access ${label}`, type: 'error' });
    }
  };
  return <VStack gap={2}>
    <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
      <HStack gap={2} vAlign="center" wrap="wrap">
        {available ? <Link onClick={() => { setTab(isKey ? 'raw' : 'x509'); setOpen(true); if (isKey) { setLoadError(null); run('show'); } }}>{label}</Link> : <Text>{label}</Text>}
        {info && <InfoTip label={`About ${label}`} content={info} />}
        {available && !isKey && cert && <Badge {...expiryBadge(cert.daysLeft)} />}
      </HStack>
      {!available && <Text color="secondary">Not available</Text>}
    </HStack>
    <Dialog isOpen={isOpen} onOpenChange={(open) => { setOpen(open); if (!open) setValue(null); }} width={640} maxHeight="90dvh">
      <DialogHeader title={label} onOpenChange={(open) => { setOpen(open); if (!open) setValue(null); }} />
      <VStack gap={4} padding={5}>
        {!isKey && <TabList value={tab} onChange={(next) => { setTab(next); if (next === 'raw' && value === null) { setLoadError(null); run('show'); } }} role="tablist" aria-label="Credential view">
          <Tab value="x509" label="X509" /><Tab value="raw" label="Raw" />
        </TabList>}
        {tab === 'x509' ? <VStack gap={3}>
          <CertDetails cert={cert} />
        </VStack> : <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '50vh', overflow: 'auto', margin: 0 }}>{loadError || value || 'Loading…'}</pre>}
        <HStack gap={2} hAlign="end" wrap="wrap">
          <Button label="Copy" size="sm" icon={<Icon icon={ClipboardDocumentIcon} />} onClick={() => run('copy')} />
          <Button label="Download" size="sm" icon={<Icon icon={ArrowDownTrayIcon} />} onClick={() => run('download')} />
        </HStack>
      </VStack>
    </Dialog>
  </VStack>;
}

function ReportedCrc({ value, expected, loading, error }) {
  const valid = (n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
  const display = loading ? 'Loading…' : error ? 'Unavailable' : valid(value) ? hex32(value) : '—';
  const comparable = !loading && !error && valid(value) && valid(expected);
  return <HStack gap={2} vAlign="center" wrap="wrap">
    <Mono>{display}</Mono>
    {comparable && <Badge variant={value === expected ? 'success' : 'error'} label={value === expected ? 'Match' : 'Mismatch'} />}
  </HStack>;
}

function CupsServerSection({ eui, prefix, available, cert, crc, action, children }) {
  return <Card><VStack gap={4}>
    <HStack hAlign="between" vAlign="center" gap={3} wrap="wrap">
      {children || <span />}
      {action}
    </HStack>
    {crc !== undefined && <Text>Credential CRC32: <Mono>{hex32(crc)}</Mono></Text>}
    <Grid columns={{ minWidth: 170, repeat: 'fit' }} gap={4}>
      <CredentialFile eui={eui} filename={`${prefix}.crt`} label="CUPS client certificate" available={available} cert={cert} />
      <CredentialFile eui={eui} filename={`${prefix}.key`} label="CUPS private key" available={available} cert={cert} isKey />
    </Grid>
  </VStack></Card>;
}

export default function GatewayDetail() {
  const { eui } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const gw = useApi(`/gateways/${eui}`, { interval: 30000 });
  const reqs = useApi(`/requests?gateway=${eui}&limit=25`, { interval: 30000 });
  const [isEditing, setEditing] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const [isRenewing, setRenewing] = useState(false);
  const g = gw.data;
  const lastRequest = reqs.data?.[0]?.request;

  const remove = async () => {
    try {
      await api(`/gateways/${eui}`, { method: 'DELETE' });
      toast({ body: `Gateway ${g.euiFormatted} removed` });
      navigate('/gateways');
    } catch (e) {
      toast({ body: e.message, type: 'error' });
    }
  };

  const renew = async () => {
    try {
      gw.setData(await api(`/gateways/${eui}/cups-cert/renew`, { method: 'POST' }));
      toast({ body: 'New CUPS client certificate issued.' });
    } catch (e) {
      toast({ body: e.message, type: 'error' });
    } finally {
      setRenewing(false);
    }
  };

  const downloadBootstrap = async () => {
    try {
      const files = await api(`/gateways/${eui}/bootstrap`);
      const group = (prefix) => Object.fromEntries(Object.entries(files).filter(([n]) => n.startsWith(prefix)));
      for (const [zip, prefix] of [['cups', 'cups'], ['tc', 'tc']]) {
        const set = group(prefix);
        if (Object.keys(set).length) downloadBlob(`${zip}.zip`, makeZip(set));
      }
    } catch (e) {
      toast({ body: e.message, type: 'error' });
    }
  };

  if (!g) {
    return <Page title="Gateway">{gw.error ? <ErrorBanner error={gw.error} /> : <Loading />}</Page>;
  }

  return (
    <Page
      title={g.name || g.euiFormatted}
      subtitle={<><Mono>{g.euiFormatted}</Mono><br />Station: {g.lastStation || '—'} · Model: {g.lastModel || '—'} · Package: {g.lastPackage || '—'}</>}
      breadcrumb={
        <Breadcrumbs>
          <BreadcrumbItem href="/gateways">Gateways</BreadcrumbItem>
          <BreadcrumbItem isCurrent>{g.name || g.euiFormatted}</BreadcrumbItem>
        </Breadcrumbs>
      }
      actions={
        <>
          <Button label="Provisioning files" icon={<Icon icon={ArrowDownTrayIcon} />} onClick={downloadBootstrap}
            tooltip="Download cups.zip (cups.*, cups-boot.*) and tc.zip (tc.*) for the Station home directory" />
          <Button label="Edit" icon={<Icon icon={PencilSquareIcon} />} onClick={() => setEditing(true)} />
          <Button label="Remove" variant="destructive" icon={<Icon icon={TrashIcon} />} onClick={() => setDeleting(true)} />
        </>
      }>
      <ErrorBanner error={gw.error} />

      <Grid columns={{ minWidth: 380, repeat: 'fit' }} gap={4}>
        <Card>
          <VStack gap={4}>
            <HStack hAlign="between" vAlign="center">
              <Heading level={3}>Last CUPS request</Heading>
              {g.lastSeenAt && <Badge variant={g.lastValid ? 'success' : 'error'} label={g.lastValid ? 'OK' : 'Rejected'} />}
            </HStack>
            <MetadataList label={{ width: 150 }}>
              <MetadataListItem label="When">{g.lastSeenAt ? `${relativeTime(g.lastSeenAt)} (${dateTime(g.lastSeenAt)})` : 'Never'}</MetadataListItem>
              <MetadataListItem label="Result">{g.lastReason || '—'}</MetadataListItem>
              <MetadataListItem label="From"><Mono>{g.lastRemoteAddr || '—'}</Mono></MetadataListItem>
              <MetadataListItem label="CUPS credential CRC32"><ReportedCrc value={lastRequest?.cupsCredCrc} expected={g.effective.cupsCredCrc} loading={reqs.loading} error={reqs.error} /></MetadataListItem>
              <MetadataListItem label="LNS credential CRC32"><ReportedCrc value={lastRequest?.tcCredCrc} expected={g.effective.configuredTcCredCrc} loading={reqs.loading} error={reqs.error} /></MetadataListItem>
            </MetadataList>
          </VStack>
        </Card>

        <Card>
          <VStack gap={4}>
            <Heading level={3}>Configuration served</Heading>
            <MetadataList label={{ width: 150 }}>
              <MetadataListItem label="CUPS URI">{g.effective.cupsUri}{g.cupsUri ? ' (override)' : ''}</MetadataListItem>
              <MetadataListItem label="LNS URI">{g.effective.tcUri || 'Not configured'}{g.tcUri ? ' (override)' : ''}</MetadataListItem>
              {g.description && <MetadataListItem label="Description">{g.description}</MetadataListItem>}
            </MetadataList>
            <VStack gap={3}>
              <Heading level={4}>LNS credentials</Heading>
              <Text>Credential CRC32: <Mono>{hex32(g.effective.configuredTcCredCrc)}</Mono></Text>
              <Grid columns={{ minWidth: 150, repeat: 'fit' }} gap={4}>
                <CredentialFile eui={eui} endpoint="lns-credentials" filename="tc.trust" label="Trust CA" available={Boolean(g.effective.tcTrust)} cert={g.effective.tcTrust} />
                <CredentialFile eui={eui} endpoint="lns-credentials" filename="tc.crt" label="Client Certificate" available={Boolean(g.tcCert)} cert={g.tcCert} info="Issued by the LNS or a trusted certificate authority, this certificate identifies the gateway during mTLS." />
                <CredentialFile eui={eui} endpoint="lns-credentials" filename="tc.key" label={g.hasTcToken && !g.tcCert ? 'Auth Token' : 'Private Key'} available={Boolean(g.tcCert || g.hasTcToken)} cert={g.tcCert} isKey info={g.hasTcToken && !g.tcCert ? 'This token authenticates the gateway to the LNS.' : 'Paired with the client certificate, this private key is used by the gateway to prove its identity during mTLS.'} />
              </Grid>
            </VStack>
          </VStack>
        </Card>

      </Grid>

      <VStack gap={4}>
        <Heading level={2}>Gateway's CUPS mTLS client credentials</Heading>
        <Grid columns={{ minWidth: 380, repeat: 'fit' }} gap={4}>
          <CupsServerSection key={`primary-${g.cupsCert?.fingerprint256}`} eui={eui} prefix="cups" available={Boolean(g.cupsCert)} cert={g.cupsCert} crc={g.effective.cupsCredCrc ?? null}
            action={<Button label="Renew" size="sm" icon={<Icon icon={ArrowPathIcon} />} onClick={() => setRenewing(true)} />}>
            {g.cupsCertRotationPending && <Text type="supporting" style={{ color: '#f87171' }}>Rotation pending: the previous certificate stays accepted until the gateway connects with this one.</Text>}
          </CupsServerSection>
        </Grid>
      </VStack>

      <Card padding={0}>
        <VStack gap={0}>
          <HStack padding={4}><Heading level={3}>Recent CUPS requests</Heading></HStack>
          {reqs.data?.length
            ? <Table data={reqs.data} columns={requestColumns} idKey="id" density="compact" dividers="rows" />
            : <HStack padding={4}><Text color="secondary">No requests yet</Text></HStack>}
        </VStack>
      </Card>

      <GatewayForm isOpen={isEditing} onOpenChange={setEditing} gateway={g} onSaved={(saved) => gw.setData(saved)} />
      <AlertDialog isOpen={isDeleting} onOpenChange={setDeleting} title={`Remove ${g.name || g.euiFormatted}?`}
        description="The gateway will be rejected on its next CUPS request. Its credentials are deleted and cannot be recovered."
        actionLabel="Remove gateway" onAction={remove} />
      <AlertDialog isOpen={isRenewing} onOpenChange={setRenewing} title="Issue a new CUPS client certificate?"
        description="The new certificate is delivered to the gateway over CUPS on its next request; its current certificate stays accepted until the gateway has switched."
        actionLabel="Renew certificate" actionVariant="primary" onAction={renew} />
    </Page>
  );
}

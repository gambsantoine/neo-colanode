import { Check, Copy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { ToolContainer } from '@colanode/ui/components/tools/tool-container';
import { ToolSegmented } from '@colanode/ui/components/tools/tool-segmented';
import { Button } from '@colanode/ui/components/ui/button';
import { Label } from '@colanode/ui/components/ui/label';
import { Textarea } from '@colanode/ui/components/ui/textarea';
import {
  decodeJwt,
  decodeText,
  encodeText,
  EncodingMode,
  encodingModes,
  HashAlgorithm,
  hashAlgorithms,
  hashText,
} from '@colanode/ui/lib/encoding';

type Section = 'encode' | 'hash' | 'jwt';
type Direction = 'encode' | 'decode';

const CopyButton = ({ value }: { value: string }) => {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!value}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      Copy
    </Button>
  );
};

const Result = ({
  label,
  value,
  error,
}: {
  label: string;
  value: string;
  error?: string | null;
}) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center justify-between">
      <Label>{label}</Label>
      <CopyButton value={value} />
    </div>
    {error ? (
      <p className="text-sm text-destructive">{error}</p>
    ) : (
      <pre className="min-h-20 rounded-md border border-input bg-muted/30 p-3 font-mono text-sm break-all whitespace-pre-wrap select-all">
        {value}
      </pre>
    )}
  </div>
);

const EncodeSection = () => {
  const [mode, setMode] = useState<EncodingMode>('base64');
  const [direction, setDirection] = useState<Direction>('encode');
  const [input, setInput] = useState('');

  const { output, error } = useMemo(() => {
    if (!input) {
      return { output: '', error: null };
    }

    try {
      return {
        output:
          direction === 'encode'
            ? encodeText(mode, input)
            : decodeText(mode, input),
        error: null,
      };
    } catch (e) {
      return {
        output: '',
        error: e instanceof Error ? e.message : 'Invalid input.',
      };
    }
  }, [mode, direction, input]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <ToolSegmented
          value={mode}
          onChange={setMode}
          options={encodingModes.map((m) => ({ value: m.id, label: m.label }))}
          aria-label="Encoding"
        />
        <ToolSegmented
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'encode', label: 'Encode' },
            { value: 'decode', label: 'Decode' },
          ]}
          aria-label="Direction"
        />
      </div>
      <Textarea
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Text to convert"
        className="min-h-32 font-mono"
        spellCheck={false}
      />
      <Result label="Result" value={output} error={error} />
    </div>
  );
};

const HashSection = () => {
  const [input, setInput] = useState('');
  const [hashes, setHashes] = useState<Record<HashAlgorithm, string> | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      hashAlgorithms.map(async (algorithm) => [
        algorithm,
        await hashText(algorithm, input),
      ])
    ).then((entries) => {
      if (!cancelled) {
        setHashes(Object.fromEntries(entries) as Record<HashAlgorithm, string>);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [input]);

  return (
    <div className="flex flex-col gap-4">
      <Textarea
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Text to hash"
        className="min-h-32 font-mono"
        spellCheck={false}
      />
      {hashAlgorithms.map((algorithm) => (
        <Result
          key={algorithm}
          label={algorithm}
          value={hashes?.[algorithm] ?? ''}
        />
      ))}
      <p className="text-xs text-muted-foreground">
        SHA-1 is only here to check existing values: do not use it for security.
      </p>
    </div>
  );
};

const JwtSection = () => {
  const [token, setToken] = useState('');

  const { decoded, error } = useMemo(() => {
    if (!token.trim()) {
      return { decoded: null, error: null };
    }

    try {
      return { decoded: decodeJwt(token), error: null };
    } catch (e) {
      return {
        decoded: null,
        error: e instanceof Error ? e.message : 'Invalid token.',
      };
    }
  }, [token]);

  return (
    <div className="flex flex-col gap-4">
      <Textarea
        value={token}
        onChange={(event) => setToken(event.target.value)}
        placeholder="Paste a JWT (eyJ...)"
        className="min-h-28 font-mono"
        spellCheck={false}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {decoded && (
        <>
          {decoded.expiresAt && (
            <p
              className={
                decoded.expired
                  ? 'text-sm text-destructive'
                  : 'text-sm text-muted-foreground'
              }
            >
              {decoded.expired ? 'Expired' : 'Expires'} on {decoded.expiresAt}
            </p>
          )}
          <Result
            label="Header"
            value={JSON.stringify(decoded.header, null, 2)}
          />
          <Result
            label="Payload"
            value={JSON.stringify(decoded.payload, null, 2)}
          />
          <p className="text-xs text-muted-foreground">
            The signature is not verified: decoding a token does not prove it is
            genuine.
          </p>
        </>
      )}
    </div>
  );
};

export const EncoderToolContainer = () => {
  const [section, setSection] = useState<Section>('encode');

  return (
    <ToolContainer>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 lg:px-10">
        <ToolSegmented
          value={section}
          onChange={setSection}
          options={[
            { value: 'encode', label: 'Encode / decode' },
            { value: 'hash', label: 'Hash' },
            { value: 'jwt', label: 'JWT' },
          ]}
          aria-label="Tool"
        />
        {section === 'encode' && <EncodeSection />}
        {section === 'hash' && <HashSection />}
        {section === 'jwt' && <JwtSection />}
        <p className="text-xs text-muted-foreground">
          Everything is computed in your browser: nothing is sent to the server.
        </p>
      </div>
    </ToolContainer>
  );
};

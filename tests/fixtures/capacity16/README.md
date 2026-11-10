# CAPACITY-16 synthetic AAC corpus

This fixture is a new mathematical 440 Hz sine, not a recording or third-party
media. It contains no speech or personal data. It may be reused and redistributed
as a project test input. No external executable/library is distributed here.
The pre-existing src/dev/fixtures/synthetic-tone.m4a is preserved and is not the
provenance basis for this corpus.

- File: tone-250ms.m4a; 3,176 bytes.
- SHA-256: d386b1035e258ef55015ad2577f08799ee3e14a04386059bdd78ed631bc22c61.
- Source duration: 0.25 s; 48 kHz mono; native AAC encoder, 64 kbit/s.
- Existing WinGet Gyan FFmpeg/ffprobe 8.1.1-full_build-www.gyan.dev; README GPL v3,
  upstream source reference 239f2c733d. No package installation/download.
- Existing binary hashes and independent demux/decode results: receipt.json.
  These binary hashes are local observations, not an independent distributor
  checksum verification. This is not a reproducible toolchain security attestation.

Reproduction (manual, only a new empty approved fixture directory; refuses overwrite):

    node tests/fixtures/capacity16/generate.cjs <EXISTING_FFMPEG_BIN_DIRECTORY>

The generator contains the complete fixed encoder/probe/decoder arguments.
All reads are the synthetic filter or this fixture; the decoder/probe protocol
allowlist is file. Child calls have 30 s and 1 MiB output limits, no shell and no
downloads. The generator is not called by tests or runtime server code.
The decoder emits PCM frame MD5 receipts, not a saved recording or playback.
No acoustic listening/playback assertion is made.

## Evidence boundary

1. Old mockM4a uses JSON and dummy mdat: only MOCK_ASR_TIMELINE.
2. This fixture has actual nested ISO BMFF sample tables and AAC:
   M4A_CONTAINER_TIMELINE is a structural claim, not a codec validity claim.
3. Existing FFmpeg independently demuxed and decoded this one fixture with
   -xerror -err_detect explode, exit 0, 13 PCM frames. The parser does not use
   FFmpeg. FFmpeg generated the fixture too, so this is not two independent
   codec implementations.
4. Actual OpenAI requests/usage/billing: zero, NOT_PROVEN.

ffprobe and the parser agree on 13 VBR samples, time base 1/48000 and
13,024 ticks = 271.333333... ms. Full decoded PCM has 13 x 1024 = 13,312 samples
= 277.333333... ms: source, container and full-frame times are different.
The strict client timer test rejects 250/271 ms and accepts 272 ms; this is
documented compatibility debt, not permission to rewrite the app timer.
Costs still reserve 180 s, never the client time. For the supported LC shape,
both stts duration and sampleCount x 1024 must fit 180 s. Thus 48 kHz tables at
179.999/180 s whose final frame extends past 180 s are rejected; structurally
mutated 32 kHz boundary tables test exact 179.999/180 acceptance and overflow.
Long/table-mutated inputs are not independently decoded corpus.

The bounded parser supports v0 headers, one self-contained AAC-LC mono/stereo
track, stco/co64, exact contiguous mdat coverage, VBR/constant sizes, standard
1024-sample frames (a single trimmed final sample), bounded free boxes, known
encoder text and roll recovery metadata. Unknown edit lists, multiple tracks,
external references, fragments, encryption, unvalidated codec/metadata variants,
extended box sizes and unsupported shapes fail closed.

The parser does NOT validate AAC payload syntax or establish how a provider
decodes or bills arbitrary uploaded bytes. The regression explicitly demonstrates
that payload corruption can retain valid tables. Production remains OFF.
No tolerance for provider usage rounding is approved.

Reference implementations/documentation (consulted 2026-11-10):
- https://www.ffmpeg.org/download.html (links the existing Windows build provider)
- https://www.gyan.dev/ffmpeg/builds/ (build distribution)
- https://raw.githubusercontent.com/FFmpeg/FFmpeg/n8.1.1/libavformat/mov.c
  (independent demuxer reference; no source copied into the parser).

"""Processa as fotos enviadas para entrada/ (HEIC ou JPG).

Para cada foto: descobre o lote (pasta entrada/LOTE/, QR da etiqueta ou data da foto),
converte para JPEG de até 2000 px em fotos/LOTE/, lê GPS, hora e o QR (ponto) e acrescenta
ao álbum do lote. Se o QR e o GPS forem lidos e o ponto ainda estiver sem coordenada ou só
com a coordenada do guia, grava a posição do GPS no ponto. A foto original sai de entrada/.
"""
import json, re, sys, unicodedata
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps
import pillow_heif

pillow_heif.register_heif_opener()

RAIZ = Path(__file__).resolve().parents[2]
ENTRADA = RAIZ / "entrada"
LOTES = RAIZ / "data" / "lotes"
EXT = {".heic", ".heif", ".jpg", ".jpeg", ".png"}
LADO = 2000


def ler_lotes():
    ids = json.loads((LOTES / "index.json").read_text(encoding="utf-8"))
    return {i: json.loads((LOTES / f"{i}.json").read_text(encoding="utf-8")) for i in ids}


def graus(v, ref):
    d, m, s = (float(x) for x in v)
    g = d + m / 60 + s / 3600
    return -g if ref in ("S", "W") else g


def meta(im):
    ex = im.getexif()
    gps = ex.get_ifd(0x8825)
    exif = ex.get_ifd(0x8769)
    lat = lon = erro = None
    try:
        lat = round(graus(gps[2], gps[1]), 7)
        lon = round(graus(gps[4], gps[3]), 7)
        if 31 in gps:
            erro = round(float(gps[31]))
    except (KeyError, TypeError, ValueError, ZeroDivisionError):
        lat = lon = None
    quando = exif.get(36867) or ex.get(306)
    dt = None
    if quando:
        try:
            dt = datetime.strptime(str(quando).strip()[:19], "%Y:%m:%d %H:%M:%S")
        except ValueError:
            pass
    return lat, lon, erro, dt


def ler_qr(im):
    det = cv2.QRCodeDetector()
    base = cv2.cvtColor(np.array(im.convert("RGB")), cv2.COLOR_RGB2GRAY)
    for lado in (1600, 2600, 1000):
        k = min(1, lado / max(base.shape))
        img = cv2.resize(base, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else base
        try:
            ok, textos, _, _ = det.detectAndDecodeMulti(img)
        except cv2.error:
            ok, textos = False, []
        for t in (textos if ok else []):
            m = re.search(r"[?&]id=([^&#]+).*#p(\d+)", t or "")
            if m:
                return m.group(1), int(m.group(2))
        t, _, _ = det.detectAndDecode(img)
        m = re.search(r"[?&]id=([^&#]+).*#p(\d+)", t or "")
        if m:
            return m.group(1), int(m.group(2))
        if k == 1:
            break
    return None


def nome_livre(lote, stem):
    base = unicodedata.normalize("NFD", stem)
    base = re.sub(r"[̀-ͯ]", "", base)
    base = re.sub(r"[^A-Za-z0-9_-]+", "_", base).strip("_") or "foto"
    usados = {a["arquivo"] for a in lote.get("album", [])}
    arq, n = f"fotos/{lote['id']}/{base}.jpg", 2
    while arq in usados or (RAIZ / arq).exists():
        arq, n = f"fotos/{lote['id']}/{base}_{n}.jpg", n + 1
    return arq


def main():
    lotes = ler_lotes()
    fotos = sorted(p for p in ENTRADA.rglob("*") if p.is_file() and p.suffix.lower() in EXT)
    if not fotos:
        print("Nenhuma foto em entrada/.")
        return
    mudou, resumo = set(), []
    for f in fotos:
        try:
            im = Image.open(f)
            lat, lon, erro, dt = meta(im)
            im = ImageOps.exif_transpose(im)
        except Exception as e:  # arquivo corrompido ou formato não suportado
            resumo.append(f"{f.name}: não abriu ({e})")
            continue
        qr = ler_qr(im)
        pasta = f.parent.name if f.parent != ENTRADA else None
        lid = pasta if pasta in lotes else (qr[0] if qr and qr[0] in lotes else None)
        if not lid and dt:
            mesmo_dia = [i for i, l in lotes.items() if l.get("data") == dt.strftime("%Y-%m-%d")]
            lid = mesmo_dia[0] if len(mesmo_dia) == 1 else None
        if not lid:
            resumo.append(f"{f.name}: lote não identificado (ponha a foto em entrada/LOTE/); ficou em entrada/")
            continue
        l = lotes[lid]
        arq = nome_livre(l, f.stem)
        destino = RAIZ / arq
        destino.parent.mkdir(parents=True, exist_ok=True)
        jpg = im.convert("RGB")
        jpg.thumbnail((LADO, LADO), Image.LANCZOS)
        jpg.save(destino, "JPEG", quality=85, optimize=True, progressive=True)
        ponto = qr[1] if qr and qr[0] == lid else None
        item = {"arquivo": arq, "origem": f.name,
                "data": dt.strftime("%Y-%m-%d") if dt else None, "hora": dt.strftime("%H:%M") if dt else None,
                "lat": lat, "lon": lon, "ponto": ponto, "ts": int(dt.timestamp() * 1000) if dt else None}
        l.setdefault("album", []).append(item)
        l["album"].sort(key=lambda a: a.get("ts") or 0)
        l.setdefault("capa", arq)
        msg = f"{f.name} → {arq}" + (f" (ponto {ponto:02d})" if ponto else "")
        p = next((p for p in l["pontos"] if p["seq"] == ponto), None) if ponto else None
        if p and lat is not None and (p.get("lat") is None or p.get("origem") == "estimada"):
            p["lat"], p["lon"] = lat, lon
            p.pop("origem", None); p.pop("aprox", None)
            p["erro_m"] = erro or 5
            if item["hora"]:
                p["hora"] = item["hora"]
            msg += ", coordenada do GPS gravada no ponto"
        resumo.append(msg)
        mudou.add(lid)
        f.unlink()
    for lid in mudou:
        (LOTES / f"{lid}.json").write_text(json.dumps(lotes[lid], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n".join(resumo))


if __name__ == "__main__":
    sys.exit(main())

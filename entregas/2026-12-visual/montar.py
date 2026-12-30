"""Trata a foto de public/login_bg.png e junta tudo em painel.html, um arquivo só."""
import base64, io
from pathlib import Path
import numpy as np
from PIL import Image

aqui = Path(__file__).parent
foto = Image.open(aqui / "../../public/login_bg.png").convert("RGB").crop((0, 262, 1024, 622)).resize((2048, 720), Image.LANCZOS)
a = np.asarray(foto).astype(float) / 255
luz = (a @ [.3, .59, .11])[..., None]

# Dia com neblina: tira o laranja, leva sombra para o verde da barra e luz para o branco esverdeado.
pontos = np.array([[.05, .14, .09], [.24, .42, .16], [.66, .79, .50], [.95, .97, .93]])
tom = np.stack([np.interp(luz[..., 0] ** .8, [0, .36, .62, .84], pontos[:, i]) for i in range(3)], -1)
dia = np.clip(.7 * tom + .3 * a * [.9, 1.12, 1.1], 0, 1)
noite = np.clip(a * [.86, .84, .8], 0, 1)

def uri(x):
    b = io.BytesIO(); Image.fromarray((x * 255).astype("uint8")).save(b, "JPEG", quality=80)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

html = (aqui / "modelo.html").read_text(encoding="utf8").replace("CENA_CLARA", uri(dia)).replace("CENA_ESCURA", uri(noite))
(aqui / "painel.html").write_text(html, encoding="utf8")
print(len(html) // 1024, "KB")

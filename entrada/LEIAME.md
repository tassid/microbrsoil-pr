# Fotos para processar

Suba aqui as fotos originais da coleta (HEIC do iPhone ou JPG). Ao subir, a Action "Processar fotos da coleta" roda sozinha:

1. descobre o lote pela pasta (`entrada/CAZ001-001/`), pelo QR da etiqueta na foto ou pela data da foto;
2. converte para JPEG em `fotos/LOTE/` e acrescenta ao álbum do lote (a primeira vira capa se ainda não houver);
3. se o QR e o GPS forem lidos e o ponto ainda estiver só com a coordenada do guia, grava a posição do GPS no ponto;
4. apaga a foto original daqui.

As fotos que ela não conseguir ligar a um lote ficam aqui, e o motivo aparece no resumo da execução, na aba Actions.

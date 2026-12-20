大富豪ゲーム - 拡張しやすい構成（第4段階）

起動方法
- index.html を GitHub Pages などの静的ホスティングに配置してください。
- ES Modules を使用しています。ローカルで直接開いて動かない場合は、簡易HTTPサーバー経由で開いてください。

ファイル構成
- index.html / css/style.css: 画面
- js/game.js: CPU対戦のゲーム進行と画面操作
- js/cards.js / rules.js / cpu.js / turns.js / effects.js: ゲーム内部処理
- js/online/: Supabase接続・部屋操作・Realtime購読の通信基盤
- backup/: 分割前の元ファイル
- character-*.png / ruined-casino.webp: 画像素材

オンライン通信基盤について
- js/online/config.js にSupabase URLとpublishable/anon keyを設定します。
- service_roleやsecret keyは絶対にブラウザへ置かないでください。
- 部屋作成・参加は create_daifugo_room / join_daifugo_room RPCを呼びます。
- RPC用SQLが未適用なら、オンライン部屋操作はまだ使えません。
- Realtime購読は部屋情報・参加者・公開ゲーム状態・自分の手札の通知を受け取るための基盤です。
- 他人の手札はRLSで保護し、ゲームの確定操作は将来サーバー側で検証します。

重要：この段階でも、ゲーム画面にオンライン対戦機能はまだ接続していません。CPU対戦を維持したまま、通信処理だけを独立したファイルとして追加した段階です。オンライン部屋作成や対戦開始が動作する完成版ではありません。

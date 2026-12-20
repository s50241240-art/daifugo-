大富豪オンライン化・第1段階（部屋作成／参加）

1. Supabase Dashboard > SQL Editor を開く
2. daifugo-online-setup.sql の内容を全部貼り付けて Run
3. 成功したらChatGPTに「SQL成功」と伝える

重要：この段階は部屋作成・部屋コード参加のサーバー側機能です。まだカードのリアルタイム同期や対戦開始は実装完了していません。次の段階でブラウザ側の接続画面と同期処理を追加します。

ブラウザ用のPublishable keyは公開情報として扱われます。service_role / secret keyは絶対にブラウザへ入れないでください。

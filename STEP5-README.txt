大富豪オンライン準備 Step 5

追加：
- online.html：オンライン部屋画面
- js/online/lobby.js：部屋作成・参加・参加者一覧・Realtime更新
- index.html：オンライン対戦へのリンク

注意：Supabaseの接続設定とSQL RPCが未完了なら、部屋作成・参加は動作しません。
js/online/config.js には今回のSupabase URLと publishable key を設定済みです。
ブラウザに置くのは publishable/anon key のみ。service_role/secret keyは絶対に置かないでください。

この段階ではロビーまでです。ゲーム開始、手札の配布、手番の同期、サーバー側ルール検証は未実装です。
GitHubへ反映する前に、SQL migrationの適用と2ブラウザでの接続テストが必要です。

ローカル確認は file:// 直開きではなく、GitHub PagesまたはローカルHTTPサーバーで行ってください。

Supabase SQLファイル：supabase/online-setup.sql
このSQLは部屋作成・参加用RPCを追加します。Supabase SQL Editorで実行する段階になったら、実行前に既存テーブル名・ポリシーとの整合性を一緒に確認してください。

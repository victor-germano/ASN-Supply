/**
 * Copia os produtos publicados do Firestore para o índice do Algolia — para
 * quando o app do Algolia é novo (ou o índice se perdeu). Só LÊ o Firestore.
 * O registro é montado pelo mesmo código que o painel admin usa.
 *
 * Uso (de dentro de apps/api), com as variáveis do Firebase e do Algolia:
 *   pnpm exec tsx scripts/reindex-algolia.ts
 */
import { AdminProductsRepository } from '../src/modules/admin-products/admin-products.repository';
import { AlgoliaService } from '../src/modules/algolia/algolia.service';
import { FirestoreService } from '../src/modules/firestore/firestore.service';

async function main() {
  const firestore = new FirestoreService();
  const algolia = new AlgoliaService();
  await algolia.configureIndex();

  // Métodos privados do repositório: reaproveitados para não duplicar o formato.
  const repository = new AdminProductsRepository(firestore, algolia) as any;
  const snapshot = await firestore.db.collection('products').get();
  let sent = 0;
  for (const doc of snapshot.docs) {
    const data = doc.data();
    if (!data.isPublished) continue;
    await repository.syncAlgolia(
      doc.id,
      data,
      await repository.resolvePrimaryImage(doc.id, undefined),
      await repository.currentVariants(doc.id),
    );
    sent++;
  }
  console.log(`${sent} produto(s) publicado(s) enviados, de ${snapshot.size} no banco.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

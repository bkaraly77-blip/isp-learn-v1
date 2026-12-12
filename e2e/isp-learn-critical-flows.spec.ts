import { expect, test, type Page } from '@playwright/test';
import { buildE2eSampleBundle } from './fixtures/sample-bundle';

async function importSampleBundleInLibrary(page: Page) {
  await page.goto('/#/bibliotheque');
  await page.getByRole('tab', { name: /Sauvegarde & Import/i }).click();
  await page.getByRole('button', { name: /Mode avancé/i }).click();
  const pasteInput = page.locator('#library-json-paste-input');
  await expect(pasteInput).toBeVisible();
  await pasteInput.fill(JSON.stringify(buildE2eSampleBundle()));
  await page.getByRole('button', { name: 'Importer le JSON saisi' }).click();
  await expect(
    page.getByText('Importation validée et enregistrée localement.'),
  ).toBeVisible();
}

test.describe('ISP-Learn — Parcours critiques E2E (J2 Phase 6)', () => {
  test('conserve exactement 5 onglets de navigation et affiche NonClinicalNotice en permanence (D-02)', async ({
    page,
  }) => {
    // Vue Desktop (sidebar)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/');

    const sidebarNav = page.getByRole('navigation', { name: 'Navigation principale' });
    const sidebarLinks = sidebarNav.getByRole('link');
    await expect(sidebarLinks).toHaveCount(5);
    await expect(sidebarLinks).toHaveText([
      'Accueil',
      'Formations',
      'Bibliothèque',
      'Veille scientifique',
      'Plus',
    ]);
    await expect(sidebarNav.getByRole('link', { name: 'Assistant IA' })).toHaveCount(0);

    // Vue Mobile (bottom bar)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNav = page.getByRole('navigation', { name: 'Navigation mobile' });
    const mobileLinks = mobileNav.getByRole('link');
    await expect(mobileLinks).toHaveCount(5);
    await expect(mobileLinks).toHaveText([
      'Accueil',
      'Formations',
      'Bibliothèque',
      'Veille',
      'Plus',
    ]);

    // Vérification permanente de <NonClinicalNotice /> et d'un unique <h1> sur chaque route
    await page.setViewportSize({ width: 1280, height: 800 });
    const routesToCheck = [
      '/#/',
      '/#/formations',
      '/#/bibliotheque',
      '/#/veille',
      '/#/plus',
      '/#/plus/assistant-ia',
      '/#/recherche',
      '/#/plus/editorial',
      '/#/plus/admin',
    ];

    for (const hashRoute of routesToCheck) {
      await page.goto(hashRoute);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(
        page.getByRole('complementary', {
          name: 'Usage exclusivement éducatif et documentaire',
        }),
      ).toBeVisible();
    }
  });

  test('bascule FR (dir="ltr") <-> AR (dir="rtl") sans rupture de mise en page', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/plus');

    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

    await page.getByRole('button', { name: /العربية/ }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1, name: 'المزيد' })).toBeVisible();
    await expect(
      page.getByRole('complementary', { name: 'استخدام تعليمي وتوثيقي حصرياً' }),
    ).toBeVisible();

    const desktopHasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(desktopHasOverflow).toBe(false);

    // Vérification RTL sur viewport mobile (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNavAr = page.getByRole('navigation', { name: 'تنقل الهاتف' });
    await expect(mobileNavAr.getByRole('link')).toHaveCount(5);

    const mobileHasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(mobileHasOverflow).toBe(false);

    // Retour vers Français (LTR)
    await page.getByRole('button', { name: /Français/ }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { level: 1, name: 'Plus' })).toBeVisible();
  });

  test('parcours 100 % hors-ligne : lecture, bibliothèque, recherche M15 et affichage honnête des modules connectés', async ({
    page,
    context,
  }) => {
    await page.goto('/#/');

    // Attendre que le Service Worker PWA soit actif et contrôle la page
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    const hasController = await page.evaluate(
      () => 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller),
    );
    if (!hasController) {
      await page.reload();
      await page.evaluate(async () => {
        if ('serviceWorker' in navigator) {
          await navigator.serviceWorker.ready;
        }
      });
    }

    // Coupure réseau complète côté navigateur
    await context.setOffline(true);
    await expect(page.getByText('Hors ligne · Prêt')).toBeVisible();

    // 1. Import JSON local et persistance IndexedDB hors ligne
    await importSampleBundleInLibrary(page);

    // 2. Catalogue & masquage d'une ressource SUSPENDED
    await page.goto('/#/formations');
    await expect(page.getByText('Parcours Hygiène Hospitalière')).toBeVisible();
    await expect(page.getByText('Précautions standard et hygiène des mains')).toBeVisible();
    await expect(page.getByText('Ressource suspendue masquée')).toHaveCount(0);

    // 3. Lecteur pédagogique dédié + favori + progression locale hors ligne
    await page
      .getByRole('button', { name: /Précautions standard et hygiène des mains/i })
      .first()
      .click();
    await expect(page.getByRole('button', { name: 'Quitter le lecteur' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Les 5 indications' })).toBeVisible();
    await expect(
      page.getByRole('complementary', { name: 'Usage exclusivement éducatif et documentaire' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Ajouter aux favoris' }).click();
    await expect(page.getByRole('button', { name: 'Retirer des favoris' })).toBeVisible();

    await page.getByRole('button', { name: 'Marquer comme terminée' }).click();
    await expect(page.getByText('Terminé (100%)')).toBeVisible();

    await page.getByRole('button', { name: 'Quitter le lecteur' }).click();

    // 4. Bibliothèque : vérification du favori persisté localement
    await page.goto('/#/bibliotheque');
    await expect(page.getByText('Favoris locaux (1)')).toBeVisible();
    await expect(page.getByText('Précautions standard et hygiène des mains')).toBeVisible();

    // 5. Recherche globale locale (M15) hors ligne
    await page.goto('/#/recherche');
    await page.locator('#local-search-input').fill('hygiène');
    await expect(
      page.getByRole('heading', {
        level: 2,
        name: 'Précautions standard et hygiène des mains',
      }),
    ).toBeVisible();
    await expect(page.getByText('Ressource suspendue masquée')).toHaveCount(0);

    // 6. Affichage honnête (HonestStateCard, D-23) sur les modules connectés
    await page.goto('/#/veille');
    await expect(page.getByText('Aucune fiche de veille en cache local')).toBeVisible();

    await page.goto('/#/plus/assistant-ia');
    await expect(page.getByText('Disponible en version connectée')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Recherche locale (M15)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ouvrir la bibliothèque (M05)' })).toBeVisible();

    await page.goto('/#/plus/editorial');
    await expect(page.getByText('Espace éditorial disponible en version connectée')).toBeVisible();

    await page.goto('/#/plus/admin');
    await expect(page.getByText('Console d’administration disponible en version connectée')).toBeVisible();
  });

  test('garde-fou client D-18 / BR-15 : bloque toute saisie contenant des identifiants patient', async ({
    page,
  }) => {
    await importSampleBundleInLibrary(page);

    // 1. Blocage dans les notes personnelles du lecteur (NIN 18 chiffres + marqueur patient)
    await page.goto('/#/lecteur/res-hands');
    await page.getByRole('button', { name: /Notes \(0\)/i }).click();
    const noteInput = page.locator('#reader-note-input');
    await expect(noteInput).toBeVisible();
    await noteInput.fill('Patient: dossier 199016123456789012 à surveiller');
    await page.getByRole('button', { name: 'Enregistrer la note' }).click();

    const readerAlert = page.getByRole('alert');
    await expect(readerAlert).toContainText('D-18 / BR-15');
    await expect(page.getByText('Aucune note enregistrée pour cette ressource.')).toBeVisible();

    // Vérifie qu'une note anonymisée reste autorisée
    await noteInput.fill('Mémo anonymisé : friction hydro-alcoolique 20 à 30 secondes.');
    await page.getByRole('button', { name: 'Enregistrer la note' }).click();
    await expect(
      page.getByText('Mémo anonymisé : friction hydro-alcoolique 20 à 30 secondes.'),
    ).toBeVisible();

    // 2. Blocage dans le programme hebdomadaire (téléphone algérien)
    await page.goto('/#/plus/plan-hebdomadaire');
    const planInput = page.locator('#weekly-plan-label');
    await expect(planInput).toBeVisible();
    await planInput.fill('Appeler patient 0551234567 pour suivi');
    await page.getByRole('button', { name: 'Ajouter au plan' }).click();

    const planAlert = page.getByRole('alert');
    await expect(planAlert).toContainText('D-18 / BR-15');
    await expect(page.getByText('Appeler patient 0551234567 pour suivi')).toHaveCount(0);
  });
});

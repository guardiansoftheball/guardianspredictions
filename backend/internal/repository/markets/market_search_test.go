package markets

import (
	"context"
	"sort"
	"testing"
	"time"

	dmarkets "socialpredict/internal/domain/markets"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func TestSearchTermsFoldsAccentsAndSplitsWords(t *testing.T) {
	got := searchTerms("  ¿Quién gana el SUPERCLÁSICO? Boca-River a ")
	want := []string{"quien", "gana", "el", "superclasico", "boca", "river"}
	if len(got) != len(want) {
		t.Fatalf("searchTerms = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("searchTerms = %v, want %v", got, want)
		}
	}
}

func TestGormRepositorySearchIgnoresAccentsWordOrderAndMatchesTags(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	repo := NewGormRepository(db)
	ctx := context.Background()

	creator := modelstesting.GenerateUser("search_creator", 1000)
	if err := db.Create(&creator).Error; err != nil {
		t.Fatalf("seed creator: %v", err)
	}

	now := time.Now().UTC().Truncate(time.Second)
	seed := func(id int64, title string) models.Market {
		m := modelstesting.GenerateMarket(id, creator.Username)
		m.QuestionTitle = title
		m.Description = ""
		m.ResolutionDateTime = now.Add(24 * time.Hour)
		m.LifecycleStatus = dmarkets.MarketLifecyclePublished
		if err := db.Create(&m).Error; err != nil {
			t.Fatalf("seed market %d: %v", id, err)
		}
		return m
	}
	clasico := seed(901, "¿Habrá más de 2.5 goles en el Superclásico?")
	bocaRiver := seed(902, "Boca vs River")
	other := seed(903, "Racing vs Independiente")

	if _, err := repo.CreateMarketTag(ctx, dmarkets.MarketTag{Slug: "copa-argentina", DisplayName: "Copa Argentina", IsActive: true, CreatedBy: "admin"}); err != nil {
		t.Fatalf("CreateMarketTag: %v", err)
	}
	if _, err := repo.SetMarketTags(ctx, other.ID, []string{"copa-argentina"}, "admin", dmarkets.MarketTagAssignmentSourceAdmin, now); err != nil {
		t.Fatalf("SetMarketTags: %v", err)
	}

	cases := []struct {
		query string
		want  []int64
	}{
		{"superclasico", []int64{clasico.ID}},
		{"SUPERCLÁSICO", []int64{clasico.ID}},
		{"habra goles", []int64{clasico.ID}},
		{"river boca", []int64{bocaRiver.ID}},
		{"copa argentina", []int64{other.ID}},
		{"boca racing", nil},
	}
	for _, tc := range cases {
		results, err := repo.Search(ctx, tc.query, dmarkets.SearchFilters{Limit: 10})
		if err != nil {
			t.Fatalf("Search(%q) error: %v", tc.query, err)
		}
		got := make([]int64, 0, len(results))
		for _, m := range results {
			got = append(got, m.ID)
		}
		sort.Slice(got, func(i, j int) bool { return got[i] < got[j] })
		if len(got) != len(tc.want) {
			t.Fatalf("Search(%q) = %v, want %v", tc.query, got, tc.want)
		}
		for i := range got {
			if got[i] != tc.want[i] {
				t.Fatalf("Search(%q) = %v, want %v", tc.query, got, tc.want)
			}
		}
	}
}
